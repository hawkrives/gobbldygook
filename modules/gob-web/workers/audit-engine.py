"""Runs the auditor in short steps, so the worker can answer messages."""

import json
import sys
import time
import types

# The auditor imports yaml, but only to read files, which we don't ask it to do
sys.modules["yaml"] = types.ModuleType("yaml")
sys.path.insert(0, "/auditor")

from dp.audit import Arguments, EstimateMsg, ProgressMsg, ResultMsg  # noqa: E402
from dp.run import run  # noqa: E402


class Audit:
    def __init__(self, student, spec):
        # Report after every combination, so that a step can end after any
        self.args = Arguments(progress_every=1)
        self.messages = run(
            self.args, student=json.loads(student), area_spec=json.loads(spec)
        )
        self.start = time.perf_counter()
        self.estimate = 0
        self.tried = 0

    def step(self, ms):
        """Work for about this long. The answer has a result once it's over."""
        until = time.perf_counter() + ms / 1000
        for message in self.messages:
            if isinstance(message, EstimateMsg):
                # An estimate can be too big for a float
                self.estimate = float(min(message.estimate, 10**300))
            elif isinstance(message, ProgressMsg):
                self.tried = message.iters
            elif isinstance(message, ResultMsg):
                self.tried = message.iters
                return self.answer(message.result.to_dict())
            if time.perf_counter() >= until:
                return self.answer(None)
        raise ValueError("The auditor found nothing to try")

    def finish(self):
        """Stop looking, and answer with the best result so far."""
        self.args.stop_after = 0
        return self.step(float("inf"))

    def answer(self, result):
        return json.dumps(
            {
                "estimate": self.estimate,
                "tried": self.tried,
                "elapsedMs": (time.perf_counter() - self.start) * 1000,
                "finished": self.args.stop_after is None,
                "result": result,
            }
        )


Audit
