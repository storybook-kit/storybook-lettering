# The same steps CI runs (.github/workflows/ci.yml), so a green local run predicts a green CI run.
# The browser tests need Chrome or Chromium ($CHROME, or the usual install paths); without one they are skipped, unless
# REQUIRE_BROWSER=1 (CI), when they fail.
PYTHON ?= python3

.PHONY: verify test-node test-python

verify: test-node test-python

test-node:
	for f in src/*.mjs tests/*.mjs; do node --check "$$f" || exit 1; done
	PYTHON=$(PYTHON) node --test tests/*.test.mjs

test-python:
	$(PYTHON) -m py_compile src/quiet.py
	$(PYTHON) -m unittest discover -s tests -p 'test_*.py' -v
