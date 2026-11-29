#!/usr/bin/env python3
"""Loopback relay: 127.0.0.1:<listen> -> host Ollama (dev only).

WHY THIS EXISTS
    The B7/AI-assistant stack is loopback-only by design:
      * `local/services/ai_bridge.py` binds `127.0.0.1` (pinned);
      * `canonical.ai_providers_multi._require_loopback_ollama_url` REJECTS any
        `OLLAMA_BASE_URL` that is not 127.0.0.1 / localhost / ::1.
    Inside the `commerce-web` container, `127.0.0.1` is the container itself and
    the local Ollama daemon runs on the host. This relay makes the host daemon
    reachable at a loopback address *inside that container*, so both rules keep
    holding instead of being weakened.

WHAT IT DOES NOT DO
    * No listener on a non-loopback address: `--listen` must be a loopback host.
    * No TLS termination, no request parsing, no auth, no logging of payloads —
      it copies bytes both ways.
    * No egress: the only possible destination is the single target given on the
      command line (the host's own Ollama), which the operator sets explicitly.

This is development plumbing for the local compose stack, not a service. It is
never used in a deployment: production resolves `OLLAMA_BASE_URL` itself.

Usage (inside the container):
    python3 scripts/ai-ollama-relay.py \
        --listen 127.0.0.1:11434 --target host.docker.internal:11434
"""
from __future__ import annotations

import argparse
import socket
import sys
import threading

LOOPBACK_HOSTS = {"127.0.0.1", "localhost", "::1"}
BUFFER = 64 * 1024
CONNECT_TIMEOUT_S = 10.0


def _split(address: str) -> tuple[str, int]:
    host, _, port = address.rpartition(":")
    if not host or not port.isdigit():
        raise argparse.ArgumentTypeError(
            f"expected host:port, got {address!r}")
    return host.strip("[]"), int(port)


def _pump(source: socket.socket, sink: socket.socket) -> None:
    try:
        while True:
            chunk = source.recv(BUFFER)
            if not chunk:
                break
            sink.sendall(chunk)
    except OSError:
        pass
    finally:
        for sock in (source, sink):
            try:
                sock.shutdown(socket.SHUT_RDWR)
            except OSError:
                pass


def _serve_connection(client: socket.socket, target: tuple[str, int]) -> None:
    try:
        upstream = socket.create_connection(target, timeout=CONNECT_TIMEOUT_S)
    except OSError:
        try:
            client.sendall(
                b"HTTP/1.1 502 Bad Gateway\r\n"
                b"Content-Length: 0\r\nConnection: close\r\n\r\n")
        except OSError:
            pass
        client.close()
        return
    upstream.settimeout(None)
    client.settimeout(None)
    threading.Thread(target=_pump, args=(client, upstream), daemon=True).start()
    _pump(upstream, client)


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description="loopback relay to host Ollama")
    parser.add_argument("--listen", default="127.0.0.1:11434",
                        help="loopback host:port to listen on")
    parser.add_argument("--target", required=True,
                        help="host:port of the real Ollama daemon")
    args = parser.parse_args(argv)

    listen_host, listen_port = _split(args.listen)
    if listen_host not in LOOPBACK_HOSTS:
        print(f"refused: --listen {listen_host} is not loopback", file=sys.stderr)
        return 2
    target = _split(args.target)

    server = socket.socket(socket.AF_INET6 if ":" in listen_host else socket.AF_INET,
                           socket.SOCK_STREAM)
    server.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    server.bind((listen_host, listen_port))
    server.listen(64)
    print(f"ollama relay {listen_host}:{listen_port} -> {target[0]}:{target[1]}",
          flush=True)

    try:
        while True:
            client, _ = server.accept()
            threading.Thread(target=_serve_connection, args=(client, target),
                             daemon=True).start()
    except KeyboardInterrupt:
        pass
    finally:
        server.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
