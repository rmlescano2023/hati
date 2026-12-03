#!/usr/bin/env python3
"""Receives files the ui-ux-tester catches in the page and writes them to Hati/Testing.

The owner's Chrome asks where to save every download, and the tester can't answer
that Finder dialog. So the tester stops the page's own download and posts the file
here instead. Standard library only, listening on 127.0.0.1:8765 alone.
"""
import json
import os
import re
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

FOLDER = '/Users/rmlescano/Documents/Projects/Hati/Testing'
PORT = 8765


def free_path(name):
    """A path in FOLDER for the name, with -2, -3 … added so an earlier file is never overwritten."""
    name = re.sub(r'[^A-Za-z0-9._ ()-]', '_', os.path.basename(name)) or 'download'
    stem, ext = os.path.splitext(name)
    path, n = os.path.join(FOLDER, name), 2
    while os.path.exists(path):
        path, n = os.path.join(FOLDER, f'{stem}-{n}{ext}'), n + 1
    return path


class Handler(BaseHTTPRequestHandler):
    def cors(self):
        # The app posts from its own origin (localhost:3000 or a vercel.app URL), so the
        # browser needs these, including Chrome's private-network header for public pages.
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
        self.send_header('Access-Control-Allow-Private-Network', 'true')

    def reply(self, status, body):
        data = json.dumps(body).encode()
        self.send_response(status)
        self.cors()
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_OPTIONS(self):
        self.send_response(204)
        self.cors()
        self.end_headers()

    def do_GET(self):
        self.reply(200, {'ok': True, 'folder': FOLDER})

    def do_POST(self):
        name = parse_qs(urlparse(self.path).query).get('name', ['download'])[0]
        data = self.rfile.read(int(self.headers.get('Content-Length', 0)))
        path = free_path(name)
        with open(path, 'wb') as f:
            f.write(data)
        print(f'saved {path} ({len(data)} bytes)', flush=True)
        self.reply(200, {'ok': True, 'path': path, 'bytes': len(data)})


if __name__ == '__main__':
    os.makedirs(FOLDER, exist_ok=True)
    print(f'saving to {FOLDER} on http://127.0.0.1:{PORT}', flush=True)
    ThreadingHTTPServer(('127.0.0.1', PORT), Handler).serve_forever()
