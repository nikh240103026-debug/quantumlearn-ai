"""
Process sandbox for submitted Python, for hosts that cannot run Docker
inside the service (such as Render).

Each run is a separate process that, before Python starts:
  * becomes an unprivileged user id that nothing else uses, so it cannot
    read the service's memory, environment or files, or other runs;
  * has no Linux capabilities and can never gain privileges;
  * gets a seccomp filter: no sockets (no network), no ptrace, mount,
    namespaces, io_uring and other kernel attack surface;
  * has CPU, memory, process, file-size and open-file limits;
  * receives an almost empty environment.

Needs Linux and a root service process (to switch user). `available()`
proves all of this with a self-test, and the caller must refuse to run
code when it returns False.
"""

import ctypes
import errno
import logging
import os
import platform
import queue
import shutil
import signal
import struct
import subprocess
import sys
import tempfile
import threading
import time
from dataclasses import dataclass
from pathlib import Path

logger = logging.getLogger("quantumlearn.sandbox")

FIRST_UID = 61000
# A class pressing Run together waits its turn. Waking (about 60 s), this wait
# and the run itself must fit in the 150 s the site allows.
QUEUE_SECONDS = 60


def _memory_limit() -> int | None:
    for path in ("/sys/fs/cgroup/memory.max", "/sys/fs/cgroup/memory/memory.limit_in_bytes"):
        try:
            return int(Path(path).read_text())
        except (OSError, ValueError):  # missing, or "max": no limit
            continue
    try:
        return os.sysconf("SC_PAGE_SIZE") * os.sysconf("SC_PHYS_PAGES")
    except (AttributeError, OSError, ValueError):
        return None


def _runs_at_once() -> int:
    """One on a small server: measured on Render's 512 MB, four Qiskit runs
    together all timed out and took the service down. CODE_RUNS_AT_ONCE
    overrides this."""
    try:
        return min(16, max(1, int(os.environ["CODE_RUNS_AT_ONCE"])))
    except (KeyError, ValueError):
        return 4 if (_memory_limit() or 0) >= 1_800_000_000 else 1


MAX_CONCURRENT = _runs_at_once()

MEMORY_BYTES = 2 * 1024 * 1024 * 1024  # address space; libraries reserve a lot
CPU_SECONDS = 35  # above the wall-clock timeout, which gives the clearer message
MAX_PROCESSES = 64
MAX_FILE_BYTES = 10 * 1024 * 1024
MAX_OPEN_FILES = 128

_uids: "queue.Queue[int]" = queue.Queue()
for _offset in range(MAX_CONCURRENT):
    _uids.put(FIRST_UID + _offset)

_self_test: bool | None = None
_self_test_lock = threading.Lock()
# Why the sandbox is off, as a short code that is safe to show in /health:
# "unsupported_platform", "not_root", "self_test_crashed" or
# "self_test_failed:<names of the checks that failed>".
_reason = "not_checked"


class SandboxBusy(Exception):
    pass


@dataclass
class RunResult:
    stdout: str
    stderr: str
    returncode: int | None
    timed_out: bool


# --------------------------------------------------------------------------
# Launcher (runs in the child, as `python process_sandbox.py <uid> <script>`)
# --------------------------------------------------------------------------

_BLOCKED = {
    "x86_64": {
        "audit_arch": 0xC000003E,
        # socket, ptrace, mount, umount2, pivot_root, chroot, swapon, reboot,
        # init_module, delete_module, kexec_load, add_key, request_key,
        # keyctl, unshare, perf_event_open, process_vm_readv/writev, setns,
        # finit_module, seccomp, bpf, kexec_file_load, userfaultfd,
        # pidfd_open, pidfd_getfd, io_uring_*, open_tree..fspick, mount_setattr
        "syscalls": [
            41, 101, 165, 166, 155, 161, 167, 169, 175, 176, 246, 248, 249,
            250, 272, 298, 310, 311, 308, 313, 317, 321, 320, 323, 434, 438,
            425, 426, 427, 428, 429, 430, 431, 432, 433, 442,
        ],
        "seccomp": 317,
    },
    "aarch64": {
        "audit_arch": 0xC00000B7,
        "syscalls": [
            198, 117, 40, 39, 41, 51, 224, 142, 105, 106, 104, 217, 218, 219,
            97, 241, 270, 271, 268, 273, 277, 280, 294, 282, 434, 438, 425,
            426, 427, 428, 429, 430, 431, 432, 433, 442,
        ],
        "seccomp": 277,
    },
}

_PR_SET_NO_NEW_PRIVS = 38
_PR_CAPBSET_DROP = 24
_PR_SET_DUMPABLE = 4


def _install_seccomp() -> None:
    arch = _BLOCKED[platform.machine()]
    load, jump_eq, jump_ge, ret = 0x20, 0x15, 0x35, 0x06
    allow, kill = 0x7FFF0000, 0x80000000
    deny = 0x00050000 | errno.EPERM

    program = [
        (load, 0, 0, 4),  # architecture
        (jump_eq, 1, 0, arch["audit_arch"]),
        (ret, 0, 0, kill),
        (load, 0, 0, 0),  # system call number
    ]
    if platform.machine() == "x86_64":
        # x32 calls would bypass the numbers below.
        program += [(jump_ge, 0, 1, 0x40000000), (ret, 0, 0, kill)]
    for number in arch["syscalls"]:
        program += [(jump_eq, 0, 1, number), (ret, 0, 0, deny)]
    program.append((ret, 0, 0, allow))

    code = b"".join(struct.pack("HBBI", *line) for line in program)
    buffer = ctypes.create_string_buffer(code, len(code))

    class Program(ctypes.Structure):
        _fields_ = [("length", ctypes.c_ushort), ("filter", ctypes.c_void_p)]

    filter_program = Program(len(program), ctypes.addressof(buffer))
    libc = ctypes.CDLL(None, use_errno=True)
    # SECCOMP_SET_MODE_FILTER
    if libc.syscall(arch["seccomp"], 1, 0, ctypes.byref(filter_program)) != 0:
        raise OSError(ctypes.get_errno(), "seccomp failed")


def _launch(uid: int, script: str) -> None:
    import resource

    workdir = os.path.dirname(script)
    os.chdir(workdir)
    os.umask(0o077)

    for name, value in (
        (resource.RLIMIT_CPU, CPU_SECONDS),
        (resource.RLIMIT_AS, MEMORY_BYTES),
        (resource.RLIMIT_NPROC, MAX_PROCESSES),
        (resource.RLIMIT_FSIZE, MAX_FILE_BYTES),
        (resource.RLIMIT_NOFILE, MAX_OPEN_FILES),
        (resource.RLIMIT_CORE, 0),
    ):
        resource.setrlimit(name, (value, value))

    libc = ctypes.CDLL(None, use_errno=True)
    for capability in range(64):
        libc.prctl(_PR_CAPBSET_DROP, capability, 0, 0, 0)

    os.setgroups([])
    os.setresgid(uid, uid, uid)
    os.setresuid(uid, uid, uid)
    if os.getuid() != uid or os.geteuid() != uid:
        raise OSError("could not drop privileges")

    if libc.prctl(_PR_SET_NO_NEW_PRIVS, 1, 0, 0, 0) != 0:
        raise OSError("no_new_privs failed")
    libc.prctl(_PR_SET_DUMPABLE, 0, 0, 0, 0)
    _install_seccomp()

    environment = {
        "PATH": "/usr/local/bin:/usr/bin:/bin",
        "HOME": workdir,
        "TMPDIR": workdir,
        "MPLCONFIGDIR": workdir,
        "MPLBACKEND": "Agg",
        "LANG": "C.UTF-8",
        "PYTHONUTF8": "1",
        "PYTHONDONTWRITEBYTECODE": "1",
        # One thread each, or the numeric libraries exceed the limits.
        "OPENBLAS_NUM_THREADS": "1",
        "OMP_NUM_THREADS": "1",
        "MKL_NUM_THREADS": "1",
        "RAYON_NUM_THREADS": "1",
        "QISKIT_PARALLEL": "FALSE",
    }
    os.execve(sys.executable, [sys.executable, "-I", "-u", script], environment)


# --------------------------------------------------------------------------
# Service side
# --------------------------------------------------------------------------


def _kill_as_user(uid: int) -> None:
    """Kill all of the user's processes as that user. Some hosts (Render) give
    root no right to signal other users' processes, but a user can always
    signal its own. Raises rather than run as anyone else."""
    if uid < FIRST_UID:
        raise ValueError("not a sandbox user")
    try:
        subprocess.run(
            ["/bin/sh", "-c", "kill -9 -1"],
            user=uid,
            group=uid,
            extra_groups=[],
            env={},
            stdin=subprocess.DEVNULL,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            timeout=5,
        )
    except (OSError, subprocess.SubprocessError):
        logger.exception("could not kill the processes of a sandbox user")


def _kill_user(uid: int) -> None:
    """Kill everything the run left behind, including detached children."""
    for _ in range(20):
        alive = False
        refused = False
        for entry in os.scandir("/proc"):
            if not entry.name.isdigit():
                continue
            try:
                if entry.stat().st_uid != uid and _real_uid(entry.name) != uid:
                    continue
                os.kill(int(entry.name), signal.SIGKILL)
                alive = alive or not _is_zombie(entry.name)
            except PermissionError:
                try:
                    refused = refused or not _is_zombie(entry.name)
                except (OSError, ValueError):
                    pass
            except (OSError, ValueError):
                continue
        if refused:
            _kill_as_user(uid)
        elif not alive:
            return
        time.sleep(0.05)
    logger.error("a sandbox user still has running processes")


def _status(pid: str, field: str) -> str:
    for line in Path(f"/proc/{pid}/status").read_text().splitlines():
        if line.startswith(field):
            return line.split()[1]
    return ""


def _real_uid(pid: str) -> int:
    return int(_status(pid, "Uid:") or -1)


def _is_zombie(pid: str) -> bool:
    return _status(pid, "State:") == "Z"


def _remove_leftovers(uid: int) -> None:
    for shared in ("/tmp", "/var/tmp", "/dev/shm"):
        try:
            entries = list(os.scandir(shared))
        except OSError:
            continue
        for entry in entries:
            try:
                if entry.stat(follow_symlinks=False).st_uid != uid:
                    continue
                if entry.is_dir(follow_symlinks=False):
                    shutil.rmtree(entry.path, ignore_errors=True)
                else:
                    os.unlink(entry.path)
            except OSError:
                continue


def run(code: str, timeout: float) -> RunResult:
    try:
        uid = _uids.get(timeout=QUEUE_SECONDS)
    except queue.Empty:
        raise SandboxBusy() from None

    # Output goes to files the run cannot reach, capped by its file-size
    # limit, so endless printing cannot fill the service's memory.
    private = tempfile.mkdtemp(prefix="ql-out-")
    workdir = tempfile.mkdtemp(prefix="ql-run-")
    try:
        script = os.path.join(workdir, "main.py")
        Path(script).write_text(code, encoding="utf-8")
        for path in (script, workdir):
            os.chown(path, uid, uid)
        os.chmod(workdir, 0o700)

        out_path, err_path = os.path.join(private, "out"), os.path.join(private, "err")
        timed_out = False
        with open(out_path, "wb") as out, open(err_path, "wb") as err:
            process = subprocess.Popen(
                [sys.executable, "-I", os.path.abspath(__file__), str(uid), script],
                stdin=subprocess.DEVNULL,
                stdout=out,
                stderr=err,
                env={"PATH": "/usr/local/bin:/usr/bin:/bin"},
                close_fds=True,
                start_new_session=True,
            )
            try:
                process.wait(timeout=timeout)
            except subprocess.TimeoutExpired:
                timed_out = True
            finally:
                if process.poll() is None:
                    try:
                        process.kill()
                    except PermissionError:
                        pass  # already the sandbox user; _kill_user stops it
                _kill_user(uid)
                try:
                    process.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    logger.error("sandbox process did not exit")

        def read(path: str) -> str:
            with open(path, "rb") as handle:
                return handle.read(1_000_000).decode("utf-8", "replace")

        return RunResult(
            stdout=read(out_path),
            stderr=read(err_path).replace(workdir + "/", ""),
            returncode=process.returncode,
            timed_out=timed_out,
        )
    finally:
        _remove_leftovers(uid)
        shutil.rmtree(workdir, ignore_errors=True)
        shutil.rmtree(private, ignore_errors=True)
        _uids.put(uid)


_SELF_TEST = """
import os, socket, sys
bad = []
def must_fail(name, action):
    try:
        action()
    except (OSError, PermissionError):
        return
    bad.append(name)
if os.getuid() < 61000 or os.geteuid() < 61000: bad.append("uid")
must_fail("setuid", lambda: os.setuid(0))
must_fail("inet", lambda: socket.socket(socket.AF_INET))
must_fail("unix", lambda: socket.socket(socket.AF_UNIX))
must_fail("netlink", lambda: socket.socket(16, 3))
must_fail("service environ", lambda: open("/proc/%d/environ" % SERVICE_PID).read())
must_fail("service memory", lambda: open("/proc/%d/mem" % SERVICE_PID, "rb").read(1))
must_fail("service fds", lambda: os.listdir("/proc/%d/fd" % SERVICE_PID))
must_fail("secret file", lambda: open(SECRET_PATH).read())
must_fail("write app", lambda: open(os.path.join(APP_DIR, "x"), "w"))
must_fail("write etc", lambda: open("/etc/ql-x", "w"))
must_fail("kill service", lambda: os.kill(SERVICE_PID, 0))
if set(os.environ) & {"QUANTUM_API_KEY", "QBRAID_API_KEY", "SANDBOX_CANARY"}: bad.append("environ")
for path in SECRET_FILES:
    must_fail(path, lambda path=path: open(path).read())
print("SANDBOX_OK" if not bad else "SANDBOX_BAD " + ",".join(bad))
"""


def _run_self_test() -> bool:
    global _reason

    if sys.platform != "linux" or platform.machine() not in _BLOCKED:
        _reason = "unsupported_platform"
        return False
    if os.geteuid() != 0:
        logger.error("process sandbox needs the service to run as root")
        _reason = "not_root"
        return False

    app = os.path.dirname(os.path.abspath(__file__))
    secrets = [
        path
        for path in (os.path.join(app, ".env"), "/etc/shadow")
        if os.path.exists(path)
    ]
    canary = tempfile.mkdtemp(prefix="ql-secret-")
    try:
        secret = os.path.join(canary, "secret")
        Path(secret).write_text("secret")
        header = (
            f"SERVICE_PID={os.getpid()}\nAPP_DIR={app!r}\n"
            f"SECRET_PATH={secret!r}\nSECRET_FILES={secrets!r}\n"
        )
        result = run(header + _SELF_TEST, timeout=20)
    except Exception:
        logger.exception("sandbox self-test crashed")
        _reason = "self_test_crashed"
        return False
    finally:
        shutil.rmtree(canary, ignore_errors=True)

    if result.stdout.strip() != "SANDBOX_OK":
        logger.error(
            "sandbox self-test failed: %s %s", result.stdout[:500], result.stderr[:500]
        )
        _reason = "self_test_failed:" + _failed_checks(result)
        return False
    _reason = "ok"
    return True


def _failed_checks(result: RunResult) -> str:
    """Names of the failed checks only: never output from the run itself."""
    line = result.stdout.strip()
    if result.timed_out:
        return "timed_out"
    if not line.startswith("SANDBOX_BAD "):
        return "did_not_start"
    known = {
        "uid", "setuid", "inet", "unix", "netlink", "service environ",
        "service memory", "service fds", "secret file", "write app",
        "write etc", "kill service", "environ",
    }
    names = [name for name in line[len("SANDBOX_BAD "):].split(",")]
    return ",".join(name if name in known else "secret file" for name in names)[:200]


def reason() -> str:
    """Why `available()` answered as it did. Call `available()` first."""
    return _reason


def available() -> bool:
    global _self_test
    with _self_test_lock:
        if _self_test is None:
            _self_test = _run_self_test()
            logger.info("process sandbox available: %s", _self_test)
        return _self_test


if __name__ == "__main__":
    _launch(int(sys.argv[1]), sys.argv[2])
