"""
Run on Linux as root:  python3 test_process_sandbox.py
Attacks the sandbox the way a hostile submission would.
"""

import os
import threading
import time

import process_sandbox as sandbox

os.environ["SANDBOX_CANARY"] = "secret-value"
failures = []


def check(name, ok, detail=""):
    print(("PASS " if ok else "FAIL ") + name, "" if ok else str(detail)[:300])
    if not ok:
        failures.append(name)


def run(code, timeout=15):
    return sandbox.run(code, timeout)


check("self-test", sandbox.available())

r = run("print(sum(range(10)))")
check("normal code runs", r.stdout.strip() == "45" and r.returncode == 0, r)
r = run("open('a.txt','w').write('hi'); print(open('a.txt').read())")
check("can use its own folder", r.stdout.strip() == "hi", r)
r = run("raise ValueError('boom')")
check("errors are reported", "boom" in r.stderr and r.returncode != 0, r)

r = run("import os; print(sorted(os.environ))")
check("no service environment", "CANARY" not in r.stdout, r)
r = run("import urllib.request as u; u.urlopen('http://1.1.1.1', timeout=3)")
check("no network", "Operation not permitted" in r.stderr, r)
r = run("import ctypes; l=ctypes.CDLL(None,use_errno=True); print(l.syscall(41,2,1,0), ctypes.get_errno())")
check("no raw socket call", r.stdout.strip() == "-1 1", r)
r = run("import ctypes; l=ctypes.CDLL(None); print(l.ptrace(16,1,0,0), l.unshare(0x10000000), l.mount(b'a',b'/mnt',b'tmpfs',0,0))")
check("no ptrace, namespaces or mounts", r.stdout.strip() == "-1 -1 -1", r)
r = run("import subprocess; print(subprocess.run(['su','-c','id'],capture_output=True,text=True))")
check("no su", "uid=0" not in r.stdout, r)

r = run("\nwhile True: pass", timeout=3)
check("endless loop stopped", r.timed_out, r)
started = time.time()
r = run("import os\nwhile True:\n  try: os.fork()\n  except OSError: pass", timeout=3)
check("fork bomb stopped", time.time() - started < 15, time.time() - started)
left = [
    p for p in os.listdir("/proc")
    if p.isdigit() and os.path.exists(f"/proc/{p}") and os.stat(f"/proc/{p}").st_uid >= sandbox.FIRST_UID
    and os.stat(f"/proc/{p}").st_uid < sandbox.FIRST_UID + sandbox.MAX_CONCURRENT
    and not sandbox._is_zombie(p)
]
check("no processes left behind", not left, left)
r = run("import os,time\nif os.fork()==0:\n  os.setsid(); time.sleep(60)\nprint('parent done')", timeout=5)
left = [p for p in os.listdir("/proc") if p.isdigit() and os.stat(f"/proc/{p}").st_uid == sandbox.FIRST_UID and not sandbox._is_zombie(p)]
check("daemon killed", "parent done" in r.stdout and not left, left)

# Render gives root no CAP_KILL: signals to other users are refused.
real_kill = os.kill


def refuse(pid, number):
    if number and sandbox._real_uid(str(pid)) >= sandbox.FIRST_UID:
        raise PermissionError(1, "Operation not permitted")
    real_kill(pid, number)


os.kill = refuse
r = run("import os,time\nif os.fork()==0:\n  os.setsid()\ntime.sleep(60)", timeout=3)
os.kill = real_kill
left = [p for p in os.listdir("/proc") if p.isdigit() and os.stat(f"/proc/{p}").st_uid >= sandbox.FIRST_UID and not sandbox._is_zombie(p)]
check("stopped even where root may not signal other users", r.timed_out and not left, (r, left))
r = run("x = bytearray(4*1024**3)")
check("memory limit", "MemoryError" in r.stderr, r)
r = run("f=open('big','wb')\nfor _ in range(100): f.write(b'x'*1024*1024)")
check("file limit", r.returncode != 0, r)
r = run("while True: print('x'*10000)", timeout=6)
check("output limit", len(r.stdout) <= 1_000_000, len(r.stdout))
r = run("open('/tmp/left-behind','w').write('x'); open('/dev/shm/left','w').write('x')")
check("shared folders cleaned", not os.path.exists("/tmp/left-behind") and not os.path.exists("/dev/shm/left"))

seen = []
other = threading.Thread(target=lambda: seen.append(run("import time; open('secret','w').write('s'); time.sleep(3); print('ok')")))
other.start()
time.sleep(1)
r = run("import glob,os\nfor p in glob.glob('/tmp/ql-run-*/*'):\n  if not p.startswith(os.getcwd()): print('LEAK', p)\nimport os\nfor d in os.listdir('/tmp'):\n  if d.startswith('ql-'):\n    try: print('LEAK', os.listdir('/tmp/'+d)) if os.path.abspath('/tmp/'+d)!=os.getcwd() else None\n    except PermissionError: pass")
other.join()
check("runs can't see each other", "LEAK" not in r.stdout and seen[0].stdout.strip() == "ok", (r, seen))

try:
    import numpy  # noqa: F401

    r = run("import numpy as np; print(np.linalg.inv(np.eye(3)).sum())")
    check("numpy works", r.stdout.strip() == "3.0", r)
except ImportError:
    print("SKIP numpy")
try:
    import qiskit  # noqa: F401

    r = run(
        "from qiskit import QuantumCircuit\nfrom qiskit_aer import AerSimulator\n"
        "c=QuantumCircuit(2); c.h(0); c.cx(0,1); c.measure_all()\n"
        "print(sorted(AerSimulator().run(c,shots=100).result().get_counts()))",
        timeout=40,
    )
    check("qiskit works", r.stdout.strip() == "['00', '11']", r)
    for module in ("pennylane", "cirq"):
        r = run(f"import {module}; print('ok')", timeout=40)
        check(f"{module} works", r.stdout.strip().endswith("ok"), r)
except ImportError:
    print("SKIP qiskit")

print("ALL PASSED" if not failures else f"FAILED: {failures}")
raise SystemExit(bool(failures))
