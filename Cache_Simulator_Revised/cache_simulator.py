"""Byte-addressed, write-allocate cache model. No dirty writeback timing model."""
from collections import OrderedDict
from dataclasses import dataclass
import random


@dataclass(frozen=True)
class CacheConfig:
    capacity: int = 16384
    block_size: int = 32
    organization: str = "set_associative"
    associativity: int = 4
    replacement: str = "LRU"
    seed: int = 42


class CacheSimulator:
    def __init__(self, config=CacheConfig()):
        self.config = config
        if config.capacity <= 0 or config.block_size <= 0 or config.capacity % config.block_size:
            raise ValueError("Capacity must be a positive multiple of block size")
        lines = config.capacity // config.block_size
        if config.organization == "direct_mapped":
            ways = 1
        elif config.organization == "fully_associative":
            ways = lines
        elif config.organization == "set_associative":
            ways = config.associativity
        else:
            raise ValueError("Unknown organization")
        if ways < 1 or lines % ways:
            raise ValueError("Associativity must divide the number of lines")
        if config.replacement not in ("LRU", "FIFO", "Random"):
            raise ValueError("Unknown replacement policy")
        self.ways = ways
        self.num_sets = lines // ways
        self.sets = [None] * self.num_sets
        self.random_slots = [None] * self.num_sets
        self.rng = random.Random(config.seed)
        self.accesses = self.hits = self.reads = self.writes = 0

    def access(self, operation, address):
        if operation not in ("R", "W") or address < 0:
            raise ValueError("Expected R or W and a nonnegative byte address")
        self.accesses += 1
        self.reads += operation == "R"
        self.writes += operation == "W"
        block = address // self.config.block_size
        index, tag = block % self.num_sets, block // self.num_sets
        lines = self.sets[index]
        if lines is None:
            lines = self.sets[index] = OrderedDict()
        if tag in lines:
            self.hits += 1
            if self.config.replacement == "LRU":
                lines.move_to_end(tag)
            return True
        if len(lines) == self.ways:
            if self.config.replacement == "Random" and self.ways > 1:
                slots = self.random_slots[index]
                victim = self.rng.randrange(self.ways)
                del lines[slots[victim]]
                slots[victim] = tag
            else:
                lines.popitem(last=False)
        elif self.config.replacement == "Random" and self.ways > 1:
            if self.random_slots[index] is None:
                self.random_slots[index] = []
            self.random_slots[index].append(tag)
        lines[tag] = None
        return False

    def statistics(self):
        total = self.accesses
        misses = total - self.hits
        return dict(total_accesses=total, reads=self.reads, writes=self.writes,
                    hits=self.hits, misses=misses,
                    hit_rate=self.hits / total if total else 0.0,
                    miss_rate=misses / total if total else 0.0)

    def run_file(self, filename):
        with open(filename, encoding="utf-8") as stream:
            for line in stream:
                line = line.strip()
                if not line or line.startswith("#"):
                    continue
                op, addr = line.split(",", 1)
                self.access(op.strip().upper(), int(addr.strip(), 0))
        return self.statistics()


def simulate_trace(filename, config):
    return CacheSimulator(config).run_file(filename)
