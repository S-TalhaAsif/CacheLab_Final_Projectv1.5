"""Run one trace with a selected cache configuration."""
import argparse
import json
from cache_simulator import CacheConfig, simulate_trace


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("trace")
    parser.add_argument("--capacity", type=int, default=16384, help="Capacity in bytes")
    parser.add_argument("--block", type=int, default=32, help="Block size in bytes")
    parser.add_argument("--organization", choices=("direct_mapped", "set_associative", "fully_associative"),
                        default="set_associative")
    parser.add_argument("--ways", type=int, default=4)
    parser.add_argument("--policy", choices=("LRU", "FIFO", "Random"), default="LRU")
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()
    config = CacheConfig(args.capacity, args.block, args.organization, args.ways, args.policy, args.seed)
    print(json.dumps(simulate_trace(args.trace, config), indent=2))


if __name__ == "__main__":
    main()
