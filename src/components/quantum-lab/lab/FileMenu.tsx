"use client";

import { useEffect, useRef, useState } from "react";
import { Cloud, Download, FilePlus2, FolderOpen, Link2, Trash2, Upload, X } from "lucide-react";

import type { CircuitDocument } from "@/lib/quantum/types";
import { createDocument, encodeShareLink, parseDocument } from "@/lib/quantum/circuit";
import { importQasm } from "@/lib/quantum/qasm";

import { downloadText } from "./panels/CodePanel";

type SavedCircuit = { id: string; name: string; qubits: number; updated_at: string };

type Props = {
  open: boolean;
  onClose: () => void;
  doc: CircuitDocument;
  onLoad: (doc: CircuitDocument) => void;
  onMessage: (message: string) => void;
};

async function readJson(response: Response) {
  try {
    return await response.json();
  } catch {
    return {};
  }
}

export default function FileMenu({ open, onClose, doc, onLoad, onMessage }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [qasm, setQasm] = useState("");
  const [saved, setSaved] = useState<SavedCircuit[] | null>(null);
  const [accountNote, setAccountNote] = useState<string | null>(null);
  const [name, setName] = useState(doc.name ?? "My circuit");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(doc.name ?? "My circuit");
    setAccountNote(null);
    fetch("/api/quantum-lab/circuits")
      .then(async (response) => {
        const data = await readJson(response);
        if (response.status === 401) setAccountNote("Sign in to save circuits to your account.");
        else if (!response.ok) setAccountNote(data.error ?? "Saved circuits are unavailable right now.");
        else setSaved(data.circuits ?? []);
      })
      .catch(() => setAccountNote("Saved circuits are unavailable right now."));
  }, [open, doc.name]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  function loadText(text: string, filename = "") {
    try {
      if (/\.qasm$/i.test(filename) || /^\s*(\/\/.*\n\s*)*OPENQASM/i.test(text)) {
        const imported = importQasm(text);
        onLoad(createDocument(imported.qubits, imported.ops, { name: filename.replace(/\.qasm$/i, "") || "Imported QASM" }));
      } else {
        onLoad(parseDocument(JSON.parse(text)));
      }
      onClose();
    } catch (error) {
      onMessage(error instanceof Error ? error.message : "That file couldn't be read.");
    }
  }

  async function saveToAccount() {
    setBusy(true);
    try {
      const response = await fetch("/api/quantum-lab/circuits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, document: doc }),
      });
      const data = await readJson(response);
      if (!response.ok) throw new Error(data.error ?? "Couldn't save.");
      setSaved((list) => [data.circuit, ...(list ?? [])]);
      onMessage(`Saved “${name}” to your account.`);
    } catch (error) {
      onMessage(error instanceof Error ? error.message : "Couldn't save.");
    } finally {
      setBusy(false);
    }
  }

  async function openSaved(id: string) {
    setBusy(true);
    try {
      const response = await fetch(`/api/quantum-lab/circuits/${id}`);
      const data = await readJson(response);
      if (!response.ok) throw new Error(data.error ?? "Couldn't open it.");
      onLoad(parseDocument(data.circuit.document));
      onClose();
    } catch (error) {
      onMessage(error instanceof Error ? error.message : "Couldn't open it.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteSaved(id: string) {
    const response = await fetch(`/api/quantum-lab/circuits/${id}`, { method: "DELETE" });
    if (response.ok) setSaved((list) => (list ?? []).filter((item) => item.id !== id));
    else onMessage((await readJson(response)).error ?? "Couldn't delete it.");
  }

  async function copyShareLink() {
    const url = `${window.location.origin}/quantum-lab#c=${encodeShareLink(doc)}`;
    if (url.length > 30000) {
      onMessage("This circuit is too large for a link. Download it as JSON instead.");
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      onMessage("Share link copied. Anyone with it can open a copy of this circuit.");
    } catch {
      window.prompt("Copy this link:", url);
    }
  }

  const section = "bg-[#0f1a2b] p-4";

  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center bg-black/70 sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label="Files">
      <div className="flex max-h-full w-full max-w-3xl flex-col bg-[#0a1220] sm:max-h-[86vh]">
        <div className="flex items-center justify-between bg-[#0f1a2b] px-5 py-4">
          <h2 className="text-lg font-semibold text-white">Circuit files</h2>
          <button type="button" onClick={onClose} className="p-2 text-slate-400 hover:text-white" aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="grid min-h-0 flex-1 gap-2 overflow-y-auto p-5 md:grid-cols-2">
          <div className={section}>
            <p className="text-xs font-semibold text-white">This circuit</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" onClick={() => { onLoad(createDocument(2, [])); onClose(); }} className="flex items-center gap-1.5 bg-[#13213a] px-3 py-2 text-xs text-slate-200 hover:bg-[#1a2c4c]">
                <FilePlus2 size={13} /> New
              </button>
              <button type="button" onClick={() => downloadText(`${(doc.name ?? "circuit").replace(/[^\w-]+/g, "_")}.quantumlearn.json`, JSON.stringify({ ...doc, type: "QuantumLearn Circuit" }, null, 2), "application/json")} className="flex items-center gap-1.5 bg-[#13213a] px-3 py-2 text-xs text-slate-200 hover:bg-[#1a2c4c]">
                <Download size={13} /> Download JSON
              </button>
              <button type="button" onClick={copyShareLink} className="flex items-center gap-1.5 bg-[#13213a] px-3 py-2 text-xs text-slate-200 hover:bg-[#1a2c4c]">
                <Link2 size={13} /> Copy share link
              </button>
            </div>
            <p className="mt-3 text-[10px] leading-4 text-slate-500">Share links carry the whole circuit in the URL, so nothing is uploaded. Ideal for sending an exercise to a class.</p>
          </div>

          <div className={section}>
            <p className="text-xs font-semibold text-white">Open a file</p>
            <input
              ref={fileRef}
              type="file"
              accept=".json,.qasm,application/json,text/plain"
              className="hidden"
              onChange={async (event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (!file) return;
                if (file.size > 1_000_000) {
                  onMessage("That file is larger than 1 MB.");
                  return;
                }
                loadText(await file.text(), file.name);
              }}
            />
            <button type="button" onClick={() => fileRef.current?.click()} className="mt-3 flex items-center gap-1.5 bg-[#13213a] px-3 py-2 text-xs text-slate-200 hover:bg-[#1a2c4c]">
              <FolderOpen size={13} /> Choose .json or .qasm
            </button>
            <p className="mt-3 text-[10px] leading-4 text-slate-500">Opens QuantumLearn files (old and new formats) and OpenQASM 2.0 / 3.0 programs from Qiskit, Cirq or papers.</p>
          </div>

          <div className={`${section} md:col-span-2`}>
            <p className="text-xs font-semibold text-white">Paste OpenQASM</p>
            <textarea
              value={qasm}
              onChange={(event) => setQasm(event.target.value)}
              rows={5}
              spellCheck={false}
              placeholder={'OPENQASM 2.0;\ninclude "qelib1.inc";\nqreg q[2];\nh q[0];\ncx q[0],q[1];'}
              aria-label="OpenQASM program"
              className="mt-2 w-full bg-[#050b14] p-3 font-mono text-[11px] text-slate-200 outline-none placeholder:text-slate-600"
            />
            <button type="button" disabled={!qasm.trim()} onClick={() => loadText(qasm, "pasted.qasm")} className="mt-2 flex items-center gap-1.5 bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-40">
              <Upload size={13} /> Import
            </button>
          </div>

          <div className={`${section} md:col-span-2`}>
            <p className="flex items-center gap-1.5 text-xs font-semibold text-white"><Cloud size={13} /> Saved to your account</p>
            {accountNote ? (
              <p className="mt-2 text-[11px] text-slate-400">{accountNote}</p>
            ) : (
              <>
                <div className="mt-3 flex gap-2">
                  <input value={name} onChange={(event) => setName(event.target.value)} maxLength={120} aria-label="Circuit name" className="min-w-0 flex-1 bg-[#13213a] px-3 py-2 text-xs text-white outline-none" />
                  <button type="button" disabled={busy || !name.trim()} onClick={saveToAccount} className="bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-40">
                    Save copy
                  </button>
                </div>
                <div className="mt-3 max-h-56 space-y-1 overflow-y-auto">
                  {(saved ?? []).map((item) => (
                    <div key={item.id} className="flex items-center gap-1 bg-[#13213a]">
                      <button type="button" disabled={busy} onClick={() => openSaved(item.id)} className="flex min-w-0 flex-1 items-center justify-between px-3 py-2 text-left hover:bg-[#1a2c4c]">
                        <span className="truncate text-xs text-slate-200">{item.name}</span>
                        <span className="shrink-0 font-mono text-[10px] text-slate-500">{item.qubits}q · {new Date(item.updated_at).toLocaleDateString()}</span>
                      </button>
                      <button type="button" onClick={() => deleteSaved(item.id)} className="px-2 py-2 text-slate-500 hover:text-red-300" aria-label={`Delete ${item.name}`}>
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))}
                  {saved && saved.length === 0 && <p className="text-[11px] text-slate-500">Nothing saved yet.</p>}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
