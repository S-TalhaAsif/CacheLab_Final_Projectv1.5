"""Execute workloads while recording explicit simulated data references."""
import random

INT = 4
A, B, C = 0x10000000, 0x20000000, 0x30000000


def matrix_multiply(n, order, emit, rows=None, columns=None):
    """Multiply selected output entries of two logical n×n matrices.

    None selects every row/column. The default runner selects a small panel
    because a full 2560³ multiplication produces tens of billions of events.
    Inputs are deterministic functions of their indices.
    """
    if order not in ("ijk", "ikj"):
        raise ValueError("Expected ijk or ikj")
    rows = range(n) if rows is None else rows
    columns = range(n) if columns is None else columns
    address = lambda base, i, j: base + (i * n + j) * INT

    def read_a(i, k):
        emit("R", address(A, i, k))
        return (i * 3 + k * 5 + 1) % 11 - 5

    def read_b(k, j):
        emit("R", address(B, k, j))
        return (k * 7 + j * 2 + 3) % 13 - 6

    checksum = 0
    for i in rows:
        if order == "ijk":
            for j in columns:
                value = 0
                for k in range(n):
                    value += read_a(i, k) * read_b(k, j)
                emit("W", address(C, i, j))
                checksum += value
        else:
            output = {}
            for j in columns:
                emit("W", address(C, i, j))
                output[j] = 0
            for k in range(n):
                a = read_a(i, k)
                for j in columns:
                    b = read_b(k, j)
                    emit("R", address(C, i, j))
                    value = output[j] + a * b
                    emit("W", address(C, i, j))
                    output[j] = value
            checksum += sum(output.values())
    return checksum


def array_traversal(n, emit):
    data = list(range(n))
    total = 0
    for i, value in enumerate(data):
        emit("R", 0x40000000 + i * INT)
        total += value
    return total


def linked_list_traversal(n, emit):
    # A seeded permutation assigns node locations once. Each node has a
    # 4-byte value and an 8-byte pointer at offset 8 in a 16-byte slot.
    slots = list(range(n))
    random.Random(42).shuffle(slots)
    base = 0x50000000
    addresses = [base + slot * 16 for slot in slots]
    nodes = {addr: (i, addresses[i + 1] if i + 1 < n else None)
             for i, addr in enumerate(addresses)}
    current = addresses[0] if addresses else None
    total = 0
    while current is not None:
        emit("R", current)
        value, next_node = nodes[current]
        total += value
        emit("R", current + 8)
        current = next_node
    return total


def search(n, method, emit):
    # Both methods search the same sorted even integers for the same targets.
    data = list(range(0, 2 * n, 2))
    targets = [2 * (n // 4), 2 * (n // 2), 2 * (n - 1), 2 * n + 1]

    def read(i):
        emit("R", 0x60000000 + i * INT)
        return data[i]

    found = []
    for target in targets:
        result = -1
        if method == "linear":
            for i in range(n):
                if read(i) == target:
                    result = i
                    break
        elif method == "binary":
            lo, hi = 0, n - 1
            while lo <= hi:
                mid = (lo + hi) // 2
                value = read(mid)
                if value == target:
                    result = mid
                    break
                if value < target:
                    lo = mid + 1
                else:
                    hi = mid - 1
        else:
            raise ValueError("Unknown search method")
        found.append(result)
    return found
