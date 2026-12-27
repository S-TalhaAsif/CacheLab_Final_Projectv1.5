import unittest
from cache_simulator import CacheConfig, CacheSimulator
from workloads.workload_programs import matrix_multiply, search, array_traversal, linked_list_traversal


class CacheTests(unittest.TestCase):
    def test_byte_offsets_and_direct_conflict(self):
        c = CacheSimulator(CacheConfig(64, 16, "direct_mapped", 1))
        self.assertEqual([c.access("R", a) for a in (0, 4, 64, 0)],
                         [False, True, False, False])
        self.assertEqual(c.statistics()["misses"], 3)

    def test_lru_and_fifo(self):
        sequence = (0, 16, 0, 32, 0)
        for policy, expected in (("LRU", 2), ("FIFO", 1)):
            c = CacheSimulator(CacheConfig(32, 16, "fully_associative", 1, policy))
            for a in sequence:
                c.access("W", a)
            self.assertEqual(c.hits, expected)
            self.assertEqual(c.statistics()["writes"], 5)

    def test_random_reproducible(self):
        def run():
            c = CacheSimulator(CacheConfig(64, 16, "fully_associative", 1, "Random", 7))
            return [c.access("R", a * 16) for a in (0, 1, 2, 3, 4, 0, 5, 1, 3)]
        self.assertEqual(run(), run())

    def test_validation(self):
        for config in (CacheConfig(0), CacheConfig(33, 16), CacheConfig(64, 16, "set_associative", 3)):
            with self.assertRaises(ValueError):
                CacheSimulator(config)
        c = CacheSimulator()
        with self.assertRaises(ValueError):
            c.access("R", -1)
        self.assertEqual(c.statistics()["total_accesses"], 0)

    def test_workloads(self):
        events = []
        emit = lambda op, addr: events.append((op, addr))
        a = matrix_multiply(5, "ijk", emit)
        self.assertTrue(events)
        events.clear()
        self.assertEqual(a, matrix_multiply(5, "ikj", emit))
        self.assertEqual(search(100, "linear", emit), search(100, "binary", emit))
        self.assertEqual(array_traversal(100, emit), linked_list_traversal(100, emit))


if __name__ == "__main__":
    unittest.main()
