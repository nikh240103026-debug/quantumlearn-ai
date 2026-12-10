"use client";

import { useMemo, useState } from "react";
import { Check, Copy, Download, Image as ImageIcon } from "lucide-react";

import type { CircuitDocument } from "@/lib/quantum/types";
import { generateCirqCode, generatePennyLaneCode, generateQiskitCode } from "@/lib/quantum/codegen";
import { exportQasm2, exportQasm3 } from "@/lib/quantum/qasm";
import { circuitQuantikz, circuitSvg } from "@/lib/quantum/diagram";

import { PanelTitle, SmallButton } from "../ui";

const FORMATS = [
  { id: "qiskit", label: "Qiskit", file: "circuit_qiskit.py" },
  { id: "cirq", label: "Cirq", file: "circuit_cirq.py" },
  { id: "pennylane", label: "PennyLane", file: "circuit_pennylane.py" },
  { id: "qasm3", label: "OpenQASM 3", file: "circuit.qasm" },
  { id: "qasm2", label: "OpenQASM 2", file: "circuit_v2.qasm" },
  { id: "json", label: "JSON", file: "circuit.quantumlearn.json" },
  { id: "latex", label: "LaTeX (quantikz)", file: "circuit.tex" },
  { id: "svg", label: "SVG image", file: "circuit.svg" },
] as const;

type Format = (typeof FORMATS)[number]["id"];

export function downloadText(filename: string, text: string, type = "text/plain") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

/** Render the circuit SVG into a PNG (2× for sharp slides) and download it. */
async function downloadPng(doc: CircuitDocument, theme: "light" | "dark") {
  const svg = circuitSvg(doc, theme);
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("Couldn't render the image."));
      image.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = image.width * 2;
    canvas.height = image.height * 2;
    const context = canvas.getContext("2d");
    if (!context) return;
    context.scale(2, 2);
    context.drawImage(image, 0, 0);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) return;
    const link = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = link;
    anchor.download = `${(doc.name ?? "circuit").replace(/[^\w-]+/g, "_")}.png`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(link);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export default function CodePanel({ doc }: { doc: CircuitDocument }) {
  const [format, setFormat] = useState<Format>("qiskit");
  const [copied, setCopied] = useState(false);

  const code = useMemo(() => {
    try {
      const context = { blocks: doc.blocks, params: doc.params };
      switch (format) {
        case "qiskit":
          return generateQiskitCode(doc.qubits, doc.ops, context);
        case "cirq":
          return generateCirqCode(doc.qubits, doc.ops, context);
        case "pennylane":
          return generatePennyLaneCode(doc.qubits, doc.ops, context);
        case "qasm3":
          return exportQasm3(doc.qubits, doc.ops, doc.blocks, doc.params);
        case "qasm2":
          return exportQasm2(doc.qubits, doc.ops, doc.blocks, doc.params);
        case "latex":
          return circuitQuantikz(doc);
        case "svg":
          return circuitSvg(doc, "light");
        case "json":
          return JSON.stringify({ ...doc, type: "QuantumLearn Circuit" }, null, 2);
      }
    } catch (error) {
      return `// ${error instanceof Error ? error.message : "This circuit can't be exported in this format."}`;
    }
  }, [doc, format]);

  const current = FORMATS.find((f) => f.id === format)!;

  return (
    <div>
      <PanelTitle eyebrow="Export" title="Code for real frameworks">
        <SmallButton
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(code);
              setCopied(true);
              window.setTimeout(() => setCopied(false), 1500);
            } catch {
              // Clipboard can be blocked; the text is still selectable.
            }
          }}
        >
          {copied ? <Check size={12} /> : <Copy size={12} />} {copied ? "Copied" : "Copy"}
        </SmallButton>
        <SmallButton onClick={() => downloadText(current.file, code, format === "json" ? "application/json" : "text/plain")}>
          <Download size={12} /> Download
        </SmallButton>
        <SmallButton onClick={() => void downloadPng(doc, "light")} title="White background, for papers and slides">
          <ImageIcon size={12} /> PNG (light)
        </SmallButton>
        <SmallButton onClick={() => void downloadPng(doc, "dark")}>
          <ImageIcon size={12} /> PNG (dark)
        </SmallButton>
      </PanelTitle>

      <div className="mb-3 flex flex-wrap gap-1">
        {FORMATS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFormat(f.id)}
            className={`px-3 py-1.5 text-[11px] font-semibold ${format === f.id ? "bg-blue-600 text-white" : "bg-[#13213a] text-slate-300 hover:bg-[#1a2c4c]"}`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {format === "svg" && (
        <div className="mb-3 overflow-auto bg-white p-3" dangerouslySetInnerHTML={{ __html: code }} />
      )}
      <pre className="max-h-[440px] overflow-auto bg-[#050b14] p-4 font-mono text-[12px] leading-5 text-slate-200">
        <code>{code}</code>
      </pre>
      <p className="mt-2 text-[10px] leading-4 text-slate-500">
        Blocks are expanded and named angles are filled in with their current values, so the code runs exactly the circuit you see.
      </p>
    </div>
  );
}
