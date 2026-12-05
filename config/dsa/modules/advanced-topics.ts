import type { DsaModule } from "../types";

export const advancedTopicsModule: DsaModule = {
  slug: "advanced-topics",
  order: 18,
  part: 3,
  partTitle: "Advanced",
  title: "Advanced Topics",
  description:
    "Bit manipulation, segment trees, Fenwick trees, and string matching.",
  kind: "lesson",
  story:
    "The toolkit for when standard structures are not enough: bit tricks, range queries, and string matching.",
  chapters: [
    {
      slug: "bit-manipulation",
      title: "Bit manipulation",
      lessonSlug: "bit-manipulation",
    },
    { slug: "segment-tree", title: "Segment tree", lessonSlug: "segment-tree" },
    {
      slug: "string-algos",
      title: "String algorithms",
      lessonSlug: "string-algorithms",
    },
  ],
  lessons: [
    {
      slug: "bit-manipulation",
      title: "Bit manipulation",
      sections: [
        {
          kind: "scenario",
          title: "The problem",
          body: `
            <p>An access-control service stores permissions as a single integer. Bit 0 means read, bit 1 means write, bit 2 means delete, and a role is the OR of the bits it grants. Checking a permission is one AND; granting one is one OR; revoking one is one AND with the complement. The same trick packs a set of 32 flags into four bytes instead of a list of strings.</p>
            <p>Bit manipulation is not a collection of magic constants. It is arithmetic in base two, where AND, OR, XOR and shifts are the operations and the machine word is the boundary. This lesson derives the tricks from that arithmetic, then spends equal time on the JavaScript boundary — 32-bit signed coercion — because that is where correct-looking code returns negative numbers.</p>
          `,
        },
        {
          kind: "concept",
          title: "The operators, and JavaScript's 32-bit rule",
          body: `
            <p>AND, OR and XOR combine bits position by position. <code>x &amp; y</code> is 1 only where both are 1; <code>x | y</code> is 1 where either is; <code>x ^ y</code> is 1 where they differ. <code>~x</code> flips every bit, which in two's complement equals <code>-x - 1</code>. Left shift <code>x &lt;&lt; k</code> multiplies by <code>2^k</code>; right shift <code>x &gt;&gt; k</code> divides by <code>2^k</code> and preserves the sign, while <code>x &gt;&gt;&gt; k</code> fills with zeros and treats the value as unsigned.</p>
            <p>JavaScript adds a constraint the arithmetic does not mention: every bitwise operator converts its operands to 32-bit signed integers first, and returns a 32-bit signed integer. <code>1 &lt;&lt; 31</code> is not 2147483648; it is -2147483648, because the high bit is the sign bit. Adding <code>&gt;&gt;&gt; 0</code> reinterprets the same 32 bits as unsigned and gives 2147483648 back. Any number outside the range wraps before the operation, so <code>(2 ** 32) | 0</code> is 0 and <code>(2 ** 32 + 5) | 0</code> is 5.</p>
            <p>The shift count is taken modulo 32. <code>x &lt;&lt; 32</code> is <code>x &lt;&lt; 0</code>, not zero, and <code>x &gt;&gt; 33</code> is <code>x &gt;&gt; 1</code>. This is the single most surprising rule for people arriving from C, where shifting by the width is undefined. If the problem needs 64-bit masks, JavaScript numbers cannot hold them bitwise; use <code>BigInt</code>, which has unbounded width and different operators.</p>
            <p>Precedence is the second trap. Comparison binds tighter than the bitwise operators, so <code>x &amp; y === 0</code> parses as <code>x &amp; (y === 0)</code>, not <code>(x &amp; y) === 0</code>. Parenthesise every bitwise expression that sits beside a comparison. The code compiles either way; only the second means what it looks like.</p>
          `,
        },
        {
          kind: "concept",
          title: "Clearing, isolating, and counting bits",
          body: `
            <p><code>x &amp; (x - 1)</code> clears the lowest set bit. Subtracting one turns the lowest 1 into 0 and every bit below it into 1; ANDing with the original keeps everything above and wipes the rest. Trace <code>x = 13</code>, binary <code>1101</code>. <code>12</code> is <code>1100</code>, and <code>13 &amp; 12 = 12</code>. Then <code>12 &amp; 11 = 8</code> (<code>1000</code>), then <code>8 &amp; 7 = 0</code>. Three operations, three set bits. Brian Kernighan's algorithm counts exactly this way, so its cost is the number of 1s, not the word width.</p>
            <p><code>x &amp; -x</code> isolates the lowest set bit. Negation in two's complement flips every bit and adds one, which leaves the lowest 1 in place and clears everything below it; ANDing recovers that single bit. For <code>x = 12</code> (<code>1100</code>), <code>-12</code> is <code>...110100</code>, and the AND is <code>4</code> (<code>0100</code>). This is the operation Fenwick trees use to walk upward.</p>
            <p>A power of two has exactly one set bit, so <code>x &amp; (x - 1)</code> is zero. The test must also require <code>x &gt; 0</code>: zero satisfies the bit equation and is not a power of two, and negative numbers have sign bits that make the equation meaningless. <code>x &gt; 0 &amp;&amp; (x &amp; (x - 1)) === 0</code> is the complete condition.</p>
            <p>XOR cancels pairs: <code>a ^ a = 0</code> and <code>a ^ 0 = a</code>. XORing a list where every value appears twice except one leaves the unique value, because the pairs annihilate regardless of order. Trace <code>[4, 1, 2, 1, 2]</code>: the two 1s and the two 2s cancel, leaving 4. A prefix XOR array extends this to subarray queries: the XOR of <code>[l..r]</code> is <code>prefix[r] ^ prefix[l-1]</code>, the same shape as a prefix sum with XOR as the inverse.</p>
          `,
        },
        {
          kind: "concept",
          title: "Masks as sets, and subsets as masks",
          body: `
            <p>A mask is a set whose elements are bit positions. With <code>n</code> items, mask <code>m</code> contains item <code>i</code> when <code>m &amp; (1 &lt;&lt; i)</code> is non-zero. Adding an item is <code>m | (1 &lt;&lt; i)</code>, removing it is <code>m &amp; ~(1 &lt;&lt; i)</code>, and testing membership is the AND. The empty set is 0 and the full set is <code>(1 &lt;&lt; n) - 1</code>, provided <code>n &lt; 31</code> so the sign bit stays clear.</p>
            <p>Enumerating every subset is a loop from 0 to <code>2^n - 1</code>, and the loop counter is the subset. For <code>n = 3</code> the masks 000 to 111 cover the eight subsets, and the cost is <code>O(2^n)</code> masks times the work per mask. If the work is "sum the included values", an incremental formulation can update the sum in <code>O(1)</code> per mask by reusing a previously computed mask, but the simple version is <code>O(n·2^n)</code>.</p>
            <p>Subset DP uses the same enumeration. A travelling-salesman table indexed by (visited mask, last city) has <code>2^n · n</code> states, each transitioning to up to <code>n</code> unvisited cities, for <code>O(2^n · n²)</code>. That is exponential, and it is still the standard exact algorithm: the alternative is <code>n!</code> permutations, and <code>2^n</code> is much smaller for every <code>n</code> above a handful.</p>
            <p>Iterating the submasks of a mask is a related pattern: <code>for (let s = m; s &gt; 0; s = (s - 1) &amp; m)</code> visits every non-empty subset of <code>m</code>, and runs <code>3^n</code> times across all masks. The expression <code>(s - 1) &amp; m</code> is the previous submask in decreasing order; it looks like a bit trick and is really set subtraction.</p>
          `,
        },
        {
          kind: "concept",
          title: "What it costs, and where it breaks",
          body: `
            <p>A bitwise operation on a 32-bit word is <code>O(1)</code>. Counting bits with Kernighan is <code>O(popcount(x))</code>, at most 32. Enumerating subsets is <code>O(2^n)</code> masks, and subset DP is <code>O(2^n · n²)</code>. Memory for a mask is one number; a DP table over masks is <code>O(2^n · n)</code> entries, which is why <code>n</code> beyond roughly 20 is impractical.</p>
            <p>The first failure is the 32-bit boundary: values above <code>2^31 - 1</code> or below <code>-2^31</code> wrap silently, and a mask that should have bit 31 set becomes negative. The second is the comparison precedence described above. The third is using <code>&gt;&gt;</code> where the value must stay unsigned; <code>&gt;&gt;&gt;</code> is the correct choice when the sign bit is data.</p>
            <p>The fourth is fraction truncation: <code>3.9 | 0</code> is 3 and <code>-3.9 | 0</code> is -3, which is truncation toward zero, not floor. The fifth is assuming bitwise operations work on <code>BigInt</code> with the same rules — they do, but mixed operands throw, so a <code>BigInt</code> mask cannot be combined with a Number mask.</p>
            <p>The sixth is the empty set. <code>1 &lt;&lt; n</code> for <code>n = 31</code> is negative, so a full-set mask written that way is wrong before it is used. Keep <code>n</code> at most 30 for signed masks, or use <code>BigInt</code>. The seventh is reading intent into a trick: <code>x &amp; -x</code> is not "negative x" and <code>~x</code> is not "not x" in the logical sense. Name the operation by what it does to the bits, or the next reader will misapply it.</p>
          `,
        },
        {
          kind: "visual",
          title: "Kernighan counts set bits",
          frames: [
            {
              id: "f1",
              kind: "array",
              caption:
                "x = 13 (binary 1101); clear the lowest set bit with x & (x - 1) and get 12.",
              state: { kind: "array", values: [13], highlight: [0] },
            },
            {
              id: "f2",
              kind: "array",
              caption:
                "Kernighan: 13 & 12 = 12, 12 & 11 = 8, 8 & 7 = 0 — one op per set bit, not per bit position.",
              state: { kind: "array", values: [13], highlight: [0] },
            },
            {
              id: "f3",
              kind: "array",
              caption:
                "Isolate the lowest set bit with x & -x: 13 & -13 = 4, the 2^2 bit itself.",
              state: { kind: "array", values: [13], highlight: [0] },
            },
          ],
        },
        {
          kind: "code",
          title: "Popcount, the unique element, and powers of two",
          language: "javascript",
          starter: `function countBits(n) {
  // TODO: Kernighan: clear the lowest set bit until zero.
  return 0;
}

function singleNumber(nums) {
  // TODO: XOR everything; pairs cancel.
  return 0;
}

function isPowerOfTwo(n) {
  // TODO: exactly one set bit, and n must be positive.
  return false;
}

console.log(countBits(13), singleNumber([4, 1, 2, 1, 2]), isPowerOfTwo(16));`,
          solution: `function countBits(n) {
  let count = 0;
  while (n !== 0) {
    n &= n - 1;
    count++;
  }
  return count;
}

function singleNumber(nums) {
  let result = 0;
  for (const value of nums) {
    result ^= value;
  }
  return result;
}

function isPowerOfTwo(n) {
  return n > 0 && (n & (n - 1)) === 0;
}

console.log(countBits(13), singleNumber([4, 1, 2, 1, 2]), isPowerOfTwo(16)); // 3 4 true`,
          tests: [
            { input: "countBits(0)", expected: "0" },
            { input: "countBits(1)", expected: "1" },
            { input: "countBits(7)", expected: "3" },
            { input: "countBits(13)", expected: "3" },
            { input: "countBits(1023)", expected: "10" },
            { input: "singleNumber([4,1,2,1,2])", expected: "4" },
            { input: "singleNumber([1])", expected: "1" },
            { input: "singleNumber([2,2,3])", expected: "3" },
            { input: "singleNumber([7,7,9,9,11])", expected: "11" },
            { input: "isPowerOfTwo(1)", expected: "true" },
            { input: "isPowerOfTwo(16)", expected: "true" },
            { input: "isPowerOfTwo(3)", expected: "false" },
            { input: "isPowerOfTwo(0)", expected: "false" },
            { input: "isPowerOfTwo(-2)", expected: "false" },
          ],
        },
        {
          kind: "your_turn",
          prompt:
            "Explain why `x & (x - 1)` clears the lowest set bit, using 13 and 12 in binary. Then say why `x & -x` isolates that bit, and why the power-of-two test must also check that x is positive.",
        },
        {
          kind: "recap",
          points: [
            "JavaScript bitwise operators coerce to 32-bit signed integers; `>>> 0` recovers the unsigned value.",
            "`x & (x - 1)` clears the lowest set bit; `x & -x` isolates it.",
            "XOR cancels pairs, which finds the unique element and powers prefix-XOR range queries.",
            "Masks encode sets; subset enumeration is O(2^n) and subset DP is O(2^n · n²).",
          ],
        },
      ],
      sources: [
        {
          label: "CP-Algorithms — Bit Manipulation",
          url: "https://cp-algorithms.com/algebra/bit-manipulation.html",
        },
        {
          label: "GeeksforGeeks — Bit Tricks for Competitive Programming",
          url: "https://www.geeksforgeeks.org/dsa/bit-tricks-competitive-programming/",
        },
      ],
      attribution:
        "Synthesis of CP-Algorithms' bit-manipulation chapter and GeeksforGeeks' bit-tricks survey, with the JavaScript 32-bit boundary and the mask-set framing written here.",
    },
    {
      slug: "segment-tree",
      title: "Segment tree & Fenwick",
      sections: [
        {
          kind: "scenario",
          title: "The problem",
          body: `
            <p>An analytics service stores one number per day and answers two questions: the sum over a date range, and the value after a correction to a single day. A prefix-sum array answers the range in constant time but needs a linear pass to rebuild after every correction. Recomputing the prefix array on each update turns a day of corrections into quadratic work.</p>
            <p>The service needs both operations fast. A Fenwick tree keeps prefix sums under point updates in <code>O(log n)</code> with one array and two short loops. A segment tree keeps any associative aggregate — sum, minimum, maximum, gcd — under point updates in <code>O(log n)</code>, and extends to range updates with lazy propagation. Both are answers to the same trade: spend logarithmic time on both operations instead of constant time on one.</p>
          `,
        },
        {
          kind: "concept",
          title: "Fenwick: one array, two loops",
          body: `
            <p>A Fenwick tree stores partial sums in an array indexed from 1. Cell <code>i</code> covers the range <code>(i - lowbit(i), i]</code>, where <code>lowbit(i) = i &amp; -i</code> is the largest power of two dividing <code>i</code>. Cell 1 covers <code>[1, 1]</code>, cell 2 covers <code>[1, 2]</code>, cell 4 covers <code>[1, 4]</code>, cell 6 covers <code>[5, 6]</code>, and cell 8 covers <code>[1, 8]</code>. The tree is implicit: the index arithmetic is the structure.</p>
            <p>To add a delta at position <code>i</code>, walk upward: <code>i += i &amp; -i</code>. For <code>i = 3</code> the cells are 3, 4, 8 — each one covers the updated position. To compute the prefix sum through <code>i</code>, walk downward: <code>i -= i &amp; -i</code>. For <code>i = 7</code> the cells are 7, 6, 4, covering <code>[7,7]</code>, <code>[5,6]</code> and <code>[1,4]</code>; their union is exactly <code>[1,7]</code> with no overlap. Each loop runs once per set bit of the index, so both are <code>O(log n)</code>.</p>
            <p>The range sum <code>[l, r]</code> is <code>prefix(r) - prefix(l - 1)</code>. The subtraction works because addition has an inverse; a prefix minimum cannot be computed this way, which is why Fenwick's range-min variant only supports monotone updates. That is the boundary between Fenwick and a segment tree.</p>
            <p>Trace the array <code>[2, 1, 5, 3, 4]</code> with a Fenwick of size 5. After building, the 1-based cells are: 1 = 2, 2 = 3, 3 = 5, 4 = 11, 5 = 4. A 1-based prefix query at 4 reads cell 4 and stops, summing 11; at 5 it reads cell 5 then cell 4, summing 15. The update at 1-based position 3 by +10 touches cells 3 and 4 — and 8 is out of range, so the walk stops.</p>
          `,
        },
        {
          kind: "concept",
          title: "Segment tree: build, query, update",
          body: `
            <p>A segment tree stores each interval's aggregate in a node. The root covers <code>[0, n-1]</code>; each node splits into two halves and its value is the combination of its children. With an array of size <code>4n</code> and 1-indexed nodes, the children of node <code>v</code> are <code>2v</code> and <code>2v+1</code>, and no node index exceeds <code>4n</code>.</p>
            <p>Build recursively: a leaf stores the array value, an internal node stores the sum of its children. Query <code>[l, r]</code> descends from the root with three cases — the node's interval is completely outside the query (return the identity, 0 for sum), completely inside (return the stored value), or partial (recurse both children and combine). Update descends to the leaf and recomputes every ancestor on the way back.</p>
            <p>Trace <code>[2, 1, 5, 3, 4]</code>. The root is 15. Its children are 8 (indices 0–2) and 7 (3–4). Node 8 splits into 3 (0–1) and 5 (2); node 3 splits into 2 and 1. Query <code>[1, 3]</code> visits node 3's right leaf (1), node 5 (5), and node 7's left leaf (3), returning 9. The decomposition uses three nodes, not the three leaves individually scanned — that is the logarithmic saving.</p>
            <p>The identity matters. Sum uses 0, minimum uses <code>Infinity</code>, maximum uses <code>-Infinity</code>, and gcd uses 0. A query that returns the wrong identity for a partial overlap produces a plausible but wrong aggregate, often only on ranges that touch the array's edge.</p>
          `,
        },
        {
          kind: "concept",
          title: "Choosing between the three structures",
          body: `
            <p>A prefix array is <code>O(n)</code> to build, <code>O(1)</code> to query and <code>O(n)</code> to update. A Fenwick tree is <code>O(n)</code> to build, <code>O(log n)</code> for both prefix query and point update, and uses one array of <code>n + 1</code>. A segment tree is <code>O(n)</code> to build, <code>O(log n)</code> for both range query and point update, and uses up to <code>4n</code>. The choice is driven by the operation mix, not by asymptotics alone: if updates are rare, the prefix array wins on constants and simplicity.</p>
            <p>Fenwick only supports operations with an inverse, because its range query subtracts two prefixes. Sum and XOR qualify; minimum and maximum do not. A segment tree stores the aggregate directly, so it supports any associative operation, including min, max, gcd and matrix product. When the operation is not invertible, the segment tree is the only one of the two that works.</p>
            <p>Range updates split the decision again. A Fenwick can support range-add plus point-query with two trees, or range-add plus range-sum with two trees and careful indexing. A segment tree supports range-add plus range-sum with lazy propagation: store a pending delta on a node and push it to the children only when a query descends. Lazy propagation is the reason segment trees are the general-purpose structure; it is also the reason their implementations are longer and easier to get wrong.</p>
            <p>An iterative segment tree of size <code>2n</code> is a middle ground: build by copying the array into the second half and combining upward, query by walking two pointers, update by walking one. It is shorter and faster than the recursive form, supports point updates and range queries, and does not support lazy propagation without extra work. If the problem is point-update/range-query, prefer it.</p>
          `,
        },
        {
          kind: "concept",
          title: "What it costs, and where it breaks",
          body: `
            <p>Fenwick: <code>O(n)</code> build, <code>O(log n)</code> update and prefix query, <code>O(n)</code> space. Segment tree: <code>O(n)</code> build, <code>O(log n)</code> query and point update, <code>O(4n)</code> space; range update with lazy propagation is also <code>O(log n)</code> amortised. A prefix array is <code>O(1)</code> query and <code>O(n)</code> update.</p>
            <p>The first failure is indexing. Fenwick is 1-based internally; calling <code>update(0, x)</code> on a 0-based wrapper without incrementing enters an infinite loop, because <code>0 &amp; -0</code> is 0 and <code>i += 0</code> never advances. The wrapper must translate exactly once. The second is using the wrong identity for a segment-tree query, as above.</p>
            <p>The third is an off-by-one in the segment-tree interval: a node covering <code>[left, right]</code> must split at <code>mid = (left + right) &gt;&gt; 1</code> and recurse <code>[left, mid]</code> and <code>[mid+1, right]</code>. Splitting at <code>mid</code> without the plus one either drops a leaf or recurses forever on a two-element range.</p>
            <p>The fourth is forgetting to recompute ancestors after an update, which leaves the tree consistent at the leaf and stale everywhere above. The fifth is running out of the <code>4n</code> array: a tree sized <code>2n</code> is enough for some layouts and not others, and the overflow is silent in JavaScript because out-of-range writes extend the array. The sixth is recursion depth — logarithmic, so safe — but a build written with a non-halving split is not.</p>
            <p>The seventh is numeric. Sums of large arrays can exceed <code>2^53</code> in JavaScript, and bitwise index arithmetic is limited to 32 bits, so an array of more than two billion elements needs a different index strategy. The eighth is mutation: a Fenwick built once and then updated with absolute values instead of deltas silently accumulates the difference.</p>
          `,
        },
        {
          kind: "visual",
          title: "Segment tree decomposes a query",
          frames: [
            {
              id: "f1",
              kind: "tree",
              caption:
                "Build: root covers [0, 4] with sum 15; left child [0, 2] holds 8, right child [3, 4] holds 7; leaves hold the array values.",
              state: {
                kind: "tree",
                nodes: [
                  { id: "n0", value: 15, left: "n1", right: "n2" },
                  { id: "n1", value: 8, left: "n3", right: "n4" },
                  { id: "n2", value: 7, left: "n5", right: "n6" },
                  { id: "n3", value: 3, left: "n7", right: "n8" },
                  { id: "n4", value: 5 },
                  { id: "n5", value: 3, left: "n9", right: "n10" },
                  { id: "n6", value: 4 },
                  { id: "n7", value: 2 },
                  { id: "n8", value: 1 },
                  { id: "n9", value: 3 },
                  { id: "n10", value: 4 },
                ],
                root: "n0",
              },
            },
            {
              id: "f2",
              kind: "tree",
              caption:
                "Query [1, 3]: descend from the root, split at the midpoint, combine the covered children; leaves 1, 2 and 3 sum to 9.",
              state: {
                kind: "tree",
                nodes: [
                  { id: "n0", value: 15, left: "n1", right: "n2" },
                  { id: "n1", value: 8, left: "n3", right: "n4" },
                  { id: "n2", value: 7, left: "n5", right: "n6" },
                  { id: "n3", value: 3, left: "n7", right: "n8" },
                  { id: "n4", value: 5 },
                  { id: "n5", value: 3, left: "n9", right: "n10" },
                  { id: "n6", value: 4 },
                  { id: "n7", value: 2 },
                  { id: "n8", value: 1 },
                  { id: "n9", value: 3 },
                  { id: "n10", value: 4 },
                ],
                root: "n0",
              },
            },
          ],
        },
        {
          kind: "code",
          title: "Fenwick prefix sums and a segment tree",
          language: "javascript",
          starter: `class Fenwick {
  constructor(n) {
    this.n = n;
    this.tree = new Array(n + 1).fill(0);
  }
  add(index, delta) {}
  prefix(index) {
    return 0;
  }
  range(left, right) {
    return 0;
  }
}

class SegmentTree {
  constructor(values) {}
  query(left, right) {
    return 0;
  }
  update(index, value) {}
}

const f = new Fenwick(5);
f.add(2, 3);
f.add(4, 1);
console.log(f.range(0, 4));`,
          solution: `class Fenwick {
  constructor(n) {
    this.n = n;
    this.tree = new Array(n + 1).fill(0);
  }
  add(index, delta) {
    for (let i = index + 1; i <= this.n; i += i & -i) {
      this.tree[i] += delta;
    }
  }
  prefix(index) {
    let sum = 0;
    for (let i = index + 1; i > 0; i -= i & -i) {
      sum += this.tree[i];
    }
    return sum;
  }
  range(left, right) {
    if (right < left) return 0;
    return this.prefix(right) - this.prefix(left - 1);
  }
}

class SegmentTree {
  constructor(values) {
    this.n = values.length;
    this.tree = new Array(4 * this.n).fill(0);
    if (this.n > 0) this.build(values, 1, 0, this.n - 1);
  }
  build(values, node, left, right) {
    if (left === right) {
      this.tree[node] = values[left];
      return;
    }
    const mid = (left + right) >> 1;
    this.build(values, node * 2, left, mid);
    this.build(values, node * 2 + 1, mid + 1, right);
    this.tree[node] = this.tree[node * 2] + this.tree[node * 2 + 1];
  }
  query(left, right) {
    if (this.n === 0 || right < left) return 0;
    return this.queryNode(1, 0, this.n - 1, left, right);
  }
  queryNode(node, left, right, queryLeft, queryRight) {
    if (queryRight < left || right < queryLeft) return 0;
    if (queryLeft <= left && right <= queryRight) return this.tree[node];
    const mid = (left + right) >> 1;
    return (
      this.queryNode(node * 2, left, mid, queryLeft, queryRight) +
      this.queryNode(node * 2 + 1, mid + 1, right, queryLeft, queryRight)
    );
  }
  update(index, value) {
    this.updateNode(1, 0, this.n - 1, index, value);
  }
  updateNode(node, left, right, index, value) {
    if (left === right) {
      this.tree[node] = value;
      return;
    }
    const mid = (left + right) >> 1;
    if (index <= mid) {
      this.updateNode(node * 2, left, mid, index, value);
    } else {
      this.updateNode(node * 2 + 1, mid + 1, right, index, value);
    }
    this.tree[node] = this.tree[node * 2] + this.tree[node * 2 + 1];
  }
}

const f = new Fenwick(5);
f.add(2, 3);
f.add(4, 1);
console.log(f.range(0, 4)); // 4`,
          tests: [
            {
              input: "const f=new Fenwick(3); f.add(0,5); f.prefix(0)",
              expected: "5",
            },
            {
              input: "const f=new Fenwick(3); f.add(0,5); f.prefix(2)",
              expected: "5",
            },
            {
              input:
                "const f=new Fenwick(5); f.add(2,3); f.add(4,1); f.range(0,4)",
              expected: "4",
            },
            {
              input:
                "const f=new Fenwick(5); f.add(1,2); f.add(3,4); f.range(1,3)",
              expected: "6",
            },
            {
              input:
                "const f=new Fenwick(2); f.add(0,1); f.add(0,2); f.prefix(0)",
              expected: "3",
            },
            {
              input: "const t=new SegmentTree([2,1,5,3,4]); t.query(1,3)",
              expected: "9",
            },
            {
              input: "const t=new SegmentTree([2,1,5,3,4]); t.query(0,4)",
              expected: "15",
            },
            {
              input: "const t=new SegmentTree([2,1,5,3,4]); t.query(2,2)",
              expected: "5",
            },
            {
              input:
                "const t=new SegmentTree([2,1,5,3,4]); t.update(2,10); t.query(1,3)",
              expected: "14",
            },
            {
              input:
                "const t=new SegmentTree([1,2,3]); t.update(0,5); t.query(0,2)",
              expected: "10",
            },
            {
              input: "const t=new SegmentTree([]); t.query(0,0)",
              expected: "0",
            },
          ],
        },
        {
          kind: "your_turn",
          prompt:
            "Explain why `i += i & -i` walks upward and `i -= i & -i` walks downward, using index 7. Then say which operation a Fenwick cannot support and why a segment tree can.",
        },
        {
          kind: "recap",
          points: [
            "Fenwick: one array, O(log n) point update and prefix query, range by subtraction.",
            "The index arithmetic is the structure: lowbit walks up on update and down on query.",
            "Segment tree: O(log n) range query and point update for any associative operation.",
            "Fenwick needs an inverse operation; segment trees add lazy propagation for range updates.",
          ],
        },
      ],
      sources: [
        {
          label: "CP-Algorithms — Segment Tree",
          url: "https://cp-algorithms.com/data_structures/segment_tree.html",
        },
        {
          label: "CP-Algorithms — Fenwick Tree",
          url: "https://cp-algorithms.com/data_structures/fenwick.html",
        },
      ],
      attribution:
        "Synthesis of CP-Algorithms' segment-tree and Fenwick chapters, with the query decomposition trace and the inverse-operation boundary written here.",
    },
    {
      slug: "string-algorithms",
      title: "String algorithms",
      sections: [
        {
          kind: "scenario",
          title: "The problem",
          body: `
            <p>A log pipeline must find every occurrence of a session token in a stream of request lines, and a bioinformatics tool must locate a short motif in a long genome. The naive approach compares the pattern at every position, which is fine until the text is a run of one repeated character and the pattern almost matches at every offset — then it degrades to quadratic and the pipeline backs up.</p>
            <p>Two algorithms remove the repetition. Knuth–Morris–Pratt precomputes how much of the pattern is also a prefix of what has already matched, so a mismatch never rechecks characters it knows. Rabin–Karp compares hashes of windows and verifies only candidates, which is linear on average and pathological under adversarial collisions. Both are worth knowing because they fail differently, and the failure is what an interviewer probes.</p>
          `,
        },
        {
          kind: "concept",
          title: "The naive scan and its worst case",
          body: `
            <p>The naive search tries every alignment and compares characters until a mismatch. On random text the first character usually fails, so the average is close to linear. On <code>text = "aaaaaaaaab"</code> and <code>pattern = "aaab"</code>, every alignment matches three characters before failing, so the cost is <code>O(n·m)</code>. The pattern length multiplies the work because the scan forgets what it learned at the previous alignment.</p>
            <p>The information it throws away is structural: after matching <code>"aaa"</code> and failing on <code>b</code>, the next alignment does not need to recheck the two <code>a</code>s it just saw. They are already known to be <code>a</code>s. KMP encodes exactly that knowledge as a prefix function, and the search consumes each character once.</p>
            <p>Count the alignments before choosing an algorithm: <code>n - m + 1</code> positions, each comparing up to <code>m</code> characters. If <code>n</code> is a few thousand, the naive scan is fine and its simplicity is a feature. If <code>n</code> is a genome and <code>m</code> is a motif, the difference between <code>n·m</code> and <code>n + m</code> is the difference between minutes and milliseconds.</p>
          `,
        },
        {
          kind: "concept",
          title: "The prefix function",
          body: `
            <p>For a pattern <code>p</code>, <code>pi[i]</code> is the length of the longest proper prefix of <code>p[0..i]</code> that is also a suffix of it. "Proper" excludes the whole substring, so <code>pi[i] &lt; i + 1</code>. For <code>"ababaca"</code> the values are <code>[0, 0, 1, 2, 3, 0, 1]</code>. At index 4 the substring is <code>"ababa"</code>; the prefix <code>"aba"</code> is also its suffix, so <code>pi[4] = 3</code>. At index 5 the <code>c</code> breaks the run, so <code>pi[5] = 0</code>. At index 6 the <code>a</code> matches the first character again, so <code>pi[6] = 1</code>.</p>
            <p>The array is computed in one pass with a candidate length <code>len</code>. If the next character matches <code>p[len]</code>, increment <code>len</code> and store it. If not, fall back to <code>pi[len - 1]</code> and try again; if <code>len</code> is already zero, store zero and advance. The fallback is the whole algorithm: it says the best border of the current prefix is the best border of the previous border, which is true because borders nest.</p>
            <p>Trace <code>"aabaaab"</code>. Values: 0, 1, 0, 1, 2, 2, 3. At the final <code>b</code>, the current border is <code>"aa"</code> (length 2), and <code>p[2]</code> is <code>b</code>, so it extends to 3. At index 5 the second <code>a</code> extends the border of length 1 to 2, and the third <code>a</code> would try to extend to 3, find <code>p[2] = b</code> instead, and fall back — which is why the value stays 2 rather than dropping to 0.</p>
            <p>The cost is <code>O(m)</code> amortised. The candidate length increases by at most one per character and every fallback decreases it, so the total number of fallbacks across the scan is bounded by the number of increases.</p>
          `,
        },
        {
          kind: "concept",
          title: "KMP search and the concatenation trick",
          body: `
            <p>Search keeps two indices: <code>i</code> in the text and <code>j</code> in the pattern. On a match, advance both. On a mismatch, do not move <code>i</code>; set <code>j = pi[j - 1]</code>, which realigns the pattern so its longest border sits under the text already matched. If <code>j</code> is zero, advance <code>i</code>. When <code>j</code> reaches the pattern length, record a match at <code>i - j</code>, then set <code>j = pi[j - 1]</code> to continue — that fallback is what finds overlapping occurrences.</p>
            <p>The concatenation trick is the same algorithm in one line: build <code>pattern + "#" + text</code> with a separator that cannot appear in either, compute the prefix function of the whole string, and every position whose value equals the pattern length is a match ending there. The separator guarantees that no border crosses the boundary, so the values in the text portion are exactly the KMP state. The cost is <code>O(n + m)</code> time and <code>O(n + m)</code> space, which is simpler to explain and more memory than the two-pointer form needs.</p>
            <p>Trace <code>text = "ababcabcabababd"</code>, <code>pattern = "ababd"</code>. The scan matches <code>abab</code> at the start, fails on <code>c</code> against <code>d</code>, falls back to <code>pi[3] = 2</code>, and resumes at the third character. It reaches the match at index 10. The text index never moves backwards; only the pattern index does, and only to a value the prefix function has already justified.</p>
            <p>Overlapping matches need the post-match fallback. After a match of <code>"aa"</code> in <code>"aaaa"</code>, resetting <code>j</code> to zero loses the overlap; setting <code>j = pi[1] = 1</code> keeps the second <code>a</code> as the start of the next match, and the scan finds three occurrences instead of two.</p>
          `,
        },
        {
          kind: "concept",
          title: "Rabin–Karp: hash the window, verify the hit",
          body: `
            <p>Rabin–Karp assigns each window a numeric hash and compares hashes instead of characters. A rolling hash updates in constant time when the window slides: remove the contribution of the outgoing character, shift the rest by one power of the base, and add the incoming character. With base <code>b</code> and modulus <code>M</code>, the hash of <code>s[i..i+m-1]</code> is <code>sum(s[i+k]·b^(m-1-k)) mod M</code>, and the update is <code>((h - s[i]·b^(m-1))·b + s[i+m]) mod M</code>.</p>
            <p>Equal hashes do not prove equal strings. When a hash matches, verify the window character by character; that check is <code>O(m)</code> and rare on random input, so the expected cost stays <code>O(n + m)</code>. Under an adversary who knows the hash, every window can collide and the cost returns to <code>O(n·m)</code>. That is the algorithm's honest worst case, and it is why security-sensitive matching uses a randomised base or a different algorithm.</p>
            <p>Signed arithmetic is the practical hazard. In JavaScript, <code>b^(m-1)</code> overflows the exact integer range quickly, so the modular multiplication must be done with a smaller base and modulus, with <code>BigInt</code>, or with a helper that multiplies modulo <code>M</code> without exceeding <code>2^53</code>. Choosing <code>M = 2^31 - 1</code> and a small base keeps intermediate products under <code>2^53</code>. A hash computed with floating-point drift produces false negatives, which are worse than false positives because verification never runs.</p>
            <p>The rolling hash is also the basis of substring equality queries: precompute prefix hashes and powers, then compare any two substrings in <code>O(1)</code>. The same collision caveat applies, and the same fix — verify, or use two moduli.</p>
          `,
        },
        {
          kind: "concept",
          title: "What it costs, and where it breaks",
          body: `
            <p>Naive: <code>O(n·m)</code> worst case, <code>O(1)</code> extra space. KMP: <code>O(n + m)</code> time, <code>O(m)</code> space for the prefix function (or <code>O(n + m)</code> for the concatenated form). Rabin–Karp: <code>O(n + m)</code> expected, <code>O(n·m)</code> worst case under collisions, <code>O(1)</code> extra space for the rolling form. Z-algorithm: <code>O(n + m)</code> time and <code>O(n + m)</code> space, with a simpler proof than KMP's fallback.</p>
            <p>The first failure is the empty pattern. KMP that indexes <code>pattern[0]</code> throws; a defined contract returns 0 matches or one match at every position. Pick one and test it. The second is the prefix function's off-by-one: <code>pi[i]</code> is a length, so the fallback reads <code>pi[len - 1]</code>, not <code>pi[len]</code>. The third is forgetting the post-match fallback, which silently misses overlaps.</p>
            <p>The fourth is hash collisions without verification, which report matches that are not there. The fifth is hash overflow, which reports misses that are. The sixth is Unicode: JavaScript string indices are UTF-16 code units, so a pattern containing an emoji is two units long by <code>length</code> and one code point long by iteration. Choose the unit at the boundary and keep it.</p>
            <p>The seventh is modifying the text while scanning, which invalidates the indices. The eighth is assuming KMP is always faster: for short patterns and random text, the naive scan's constant factor wins, and the prefix function is pure overhead. Measure before replacing a correct simple loop.</p>
          `,
        },
        {
          kind: "visual",
          title: "The prefix function drives the search",
          frames: [
            {
              id: "f1",
              kind: "array",
              caption:
                "Naive scan compares from every alignment; KMP's prefix function realigns the pattern at the previous failure.",
              state: {
                kind: "array",
                values: ["a", "a", "b", "a", "a", "a", "b"],
                highlight: [6],
              },
            },
            {
              id: "f2",
              kind: "array",
              caption:
                "Prefix function for 'aabaaab': pi = [0, 1, 0, 1, 2, 2, 3] — the longest border of each prefix.",
              state: {
                kind: "array",
                values: [0, 1, 0, 1, 2, 2, 3],
                highlight: [6],
              },
            },
          ],
        },
        {
          kind: "code",
          title: "KMP search and occurrence count",
          language: "javascript",
          starter: `function buildPrefix(pattern) {
  // TODO: pi[i] = longest proper prefix of pattern[0..i] that is also a suffix.
  return [];
}

function kmpSearch(text, pattern) {
  // TODO: return the first index, or -1.
  return -1;
}

function countOccurrences(text, pattern) {
  // TODO: count overlapping matches.
  return 0;
}

console.log(kmpSearch("ababcabcabababd", "ababd"));
console.log(countOccurrences("aaaa", "aa"));`,
          solution: `function buildPrefix(pattern) {
  const pi = new Array(pattern.length).fill(0);
  let length = 0;
  for (let i = 1; i < pattern.length; i++) {
    while (length > 0 && pattern[i] !== pattern[length]) {
      length = pi[length - 1];
    }
    if (pattern[i] === pattern[length]) {
      length++;
      pi[i] = length;
    }
  }
  return pi;
}

function kmpSearch(text, pattern) {
  if (pattern.length === 0) return 0;
  const pi = buildPrefix(pattern);
  let matched = 0;
  for (let i = 0; i < text.length; i++) {
    while (matched > 0 && text[i] !== pattern[matched]) {
      matched = pi[matched - 1];
    }
    if (text[i] === pattern[matched]) matched++;
    if (matched === pattern.length) return i - matched + 1;
  }
  return -1;
}

function countOccurrences(text, pattern) {
  if (pattern.length === 0) return 0;
  const pi = buildPrefix(pattern);
  let matched = 0;
  let count = 0;
  for (let i = 0; i < text.length; i++) {
    while (matched > 0 && text[i] !== pattern[matched]) {
      matched = pi[matched - 1];
    }
    if (text[i] === pattern[matched]) matched++;
    if (matched === pattern.length) {
      count++;
      matched = pi[matched - 1];
    }
  }
  return count;
}

console.log(kmpSearch("ababcabcabababd", "ababd")); // 10
console.log(countOccurrences("aaaa", "aa")); // 3`,
          tests: [
            { input: "kmpSearch('hello','ll')", expected: "2" },
            { input: "kmpSearch('aaaa','aa')", expected: "0" },
            { input: "kmpSearch('abc','d')", expected: "-1" },
            { input: "kmpSearch('abc','')", expected: "0" },
            { input: "kmpSearch('','a')", expected: "-1" },
            { input: "kmpSearch('ababcabcabababd','ababd')", expected: "10" },
            { input: "countOccurrences('aaaa','aa')", expected: "3" },
            { input: "countOccurrences('abcabc','abc')", expected: "2" },
            { input: "countOccurrences('abc','d')", expected: "0" },
            { input: "countOccurrences('','a')", expected: "0" },
            { input: "countOccurrences('a','a')", expected: "1" },
            { input: "countOccurrences('aabaaab','aa')", expected: "3" },
          ],
        },
        {
          kind: "your_turn",
          prompt:
            "Compute the prefix function for `aabaaab` by hand, then explain why the fallback reads `pi[len - 1]` rather than `pi[len]`. Finally, say why Rabin–Karp must verify a hash match and what its worst case is.",
        },
        {
          kind: "recap",
          points: [
            "Naive search is O(n·m) when the pattern almost matches at every offset.",
            "The prefix function records the longest proper border; KMP falls back along it instead of rechecking.",
            "After a match, fall back to the prefix value to find overlapping occurrences.",
            "Rabin–Karp is O(n+m) expected, needs verification, and degrades to O(n·m) under collisions.",
          ],
        },
      ],
      sources: [
        {
          label: "CP-Algorithms — Prefix Function and KMP",
          url: "https://cp-algorithms.com/string/prefix-function.html",
        },
        {
          label: "CP-Algorithms — String Hashing",
          url: "https://cp-algorithms.com/string/string-hashing.html",
        },
      ],
      attribution:
        "Synthesis of CP-Algorithms' prefix-function and string-hashing chapters, with the overlapping-match trace and the JavaScript hash-overflow note written here.",
    },
  ],
  interviewByte: {
    shape: "Find all occurrences of a pattern in a text.",
    strongAnswer:
      "KMP in O(n+m) time. Explain the LPS array and how it avoids re-matching.",
    trap: "Naive O(n·m) search, or confusing KMP with Rabin-Karp.",
  },
  recap: [
    "Bit tricks: x & (x-1), XOR, bitmask.",
    "Segment/Fenwick: O(log n) range queries.",
    "KMP: O(n+m) pattern matching.",
  ],
  attribution: "Synthesis of Striver's A2Z advanced section.",
};
