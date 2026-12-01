import os
import shutil
import socket
import subprocess
import sys
from time import monotonic, sleep
from urllib.error import URLError
from urllib.request import urlopen

import pytest
from playwright.sync_api import sync_playwright


@pytest.fixture(scope="session")
def lab_url():
    """An existing Compose stack or a fresh API on an OS-assigned port."""
    if url := os.environ.get("ECONOLAB_TEST_URL"):
        yield url.rstrip("/")
        return

    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        listener.listen()
        url = f"http://127.0.0.1:{listener.getsockname()[1]}"
        with subprocess.Popen(
            [
                sys.executable,
                "-m",
                "uvicorn",
                "econolab.main:app",
                "--fd",
                str(listener.fileno()),
            ],
            pass_fds=(listener.fileno(),),
        ) as server:
            try:
                deadline = monotonic() + 20
                while monotonic() < deadline:
                    if server.poll() is not None:
                        pytest.fail("Сервер завершился до проверки /health")
                    try:
                        with urlopen(url + "/health", timeout=0.5):
                            break
                    except (URLError, TimeoutError):
                        sleep(0.1)
                else:
                    pytest.fail("Сервер не ответил на /health за 20 секунд")
                yield url
            finally:
                server.terminate()
                try:
                    server.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    server.kill()


@pytest.fixture(scope="session")
def chromium():
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            executable_path=shutil.which("google-chrome") or shutil.which("chromium")
        )
        yield browser
        browser.close()


@pytest.fixture
def page(chromium):
    context = chromium.new_context(
        viewport={"width": 1366, "height": 900}, locale="ru-RU"
    )
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    yield page
    context.close()
    assert not errors, errors
