import type { DsaModule } from "../types";

export const heapsModule: DsaModule = {
  slug: "heaps",
  order: 13,
  part: 2,
  partTitle: "Patterns",
  title: "Heaps & Priority Queues",
  description: "Min/max heap, heapify, top-K, median from stream.",
  kind: "lesson",
  story:
    "A heap gives O(1) access to the min/max and O(log n) insert/remove. It is the engine behind priority queues, schedulers, and Dijkstra.",
  chapters: [
    { slug: "heap-basics", title: "Heap basics", lessonSlug: "heap-basics" },
    {
      slug: "heap-ops",
      title: "Heap operations",
      lessonSlug: "heap-operations",
    },
    { slug: "top-k", title: "Top-K problems", lessonSlug: "top-k" },
  ],
  lessons: [
    {
      slug: "heap-basics",
      title: "Heap basics",
      sections: [
        {
          kind: "scenario",
          title: "The problem",
          body: `
            <p>A job scheduler holds 200,000 pending tasks and must always run the one with the earliest deadline. New tasks arrive continuously, and finished tasks are removed. Re-sorting the queue after every change is <code>O(n log n)</code> per operation, which at this size is millions of comparisons per second. Scanning for the minimum is <code>O(n)</code>, still too slow at this rate.</p>
            <p>The scheduler only ever needs three things: look at the smallest deadline, insert a new deadline, and remove the smallest. It never needs to search for an arbitrary deadline, and it never needs the full sorted order. A structure that keeps just enough order to answer the first query cheaply — and nothing more — is the right fit, and that structure is a heap.</p>
          `,
        },
        {
          kind: "concept",
          title: "The heap property, and why it is weaker than sorting",
          body: `
            <p>A <em>min-heap</em> is a binary tree in which every parent is less than or equal to both of its children. That is the entire invariant. It says nothing about the relationship between siblings, or between a node and its cousins, or between the left and right subtrees. The root is therefore the minimum of the whole tree — every other node is below some ancestor chain that ends at the root, and each step down only increases the value.</p>
            <p>Compare that with a binary search tree, which orders the entire left subtree before the node and the entire right subtree after it. A BST supports search for an arbitrary key in <code>O(h)</code>; a heap cannot search at all, because a value smaller than the root's right child may sit anywhere in the right subtree. The heap trades search away and gets two things in return: the minimum is <code>O(1)</code>, and rebalancing after an insert is a single root-to-leaf path rather than a rotation scheme.</p>
            <p>Trace the array <code>[1, 3, 2, 7, 4, 5, 8]</code> as a heap. Index 0 holds 1, its children are 3 and 2, both larger. Index 1 holds 3, its children are 7 and 4, both larger. Index 2 holds 2, its children are 5 and 8, both larger. Every parent-child pair satisfies the property, so it is a valid min-heap. Notice that index 3 (value 7) is greater than index 5 (value 5), which a sorted array would never allow — the heap simply does not care.</p>
          `,
        },
        {
          kind: "concept",
          title: "The complete-tree shape and the array encoding",
          body: `
            <p>A heap is always a <em>complete</em> binary tree: every level is full except possibly the last, and the last level is filled left to right. That shape is what makes the array encoding exact. Number the nodes level by level, left to right, from 0. Then for the node at index <code>i</code>:</p>
            <ul>
              <li>parent: <code>⌊(i − 1) / 2⌋</code></li>
              <li>left child: <code>2i + 1</code></li>
              <li>right child: <code>2i + 2</code></li>
            </ul>
            <p>Trace <code>[1, 3, 2, 7, 4, 5, 8]</code>. Index 3 (value 7) has parent <code>⌊2 / 2⌋ = 1</code>, value 3, and no children because <code>2·3 + 1 = 7</code> is out of bounds. Index 2 (value 2) has children 5 and 6, values 5 and 8. Index 6 (value 8) has parent <code>⌊5 / 2⌋ = 2</code>, value 2. Every edge in the drawing is recovered from arithmetic, with no pointers and no per-node allocation.</p>
            <p>Completeness also bounds the height. A complete tree with <code>n</code> nodes has height <code>⌊log₂ n⌋</code>, because level <code>d</code> can hold <code>2<sup>d</sup></code> nodes and the levels before it are full. So a root-to-leaf path is at most about 18 steps for 200,000 elements — the number that makes every heap operation logarithmic.</p>
          `,
        },
        {
          kind: "concept",
          title: "Sift-up: insert in one path",
          body: `
            <p>Insert appends the new value at the end of the array, which is exactly the next free slot in the complete tree, so the shape stays complete. The heap property may now be violated between the new node and its parent. Sift-up fixes it: while the node is smaller than its parent, swap them and move up. The loop stops at the root or as soon as the parent is smaller.</p>
            <p>Trace inserting 0 into <code>[1, 3, 2, 7, 4, 5, 8]</code>. Append at index 7: <code>[1, 3, 2, 7, 4, 5, 8, 0]</code>. Parent of 7 is index 3 (value 7): 0 &lt; 7, swap → <code>[1, 3, 2, 0, 4, 5, 8, 7]</code>. Now at index 3, parent is index 1 (value 3): 0 &lt; 3, swap → <code>[1, 0, 2, 3, 4, 5, 8, 7]</code>. Now at index 1, parent is index 0 (value 1): 0 &lt; 1, swap → <code>[0, 1, 2, 3, 4, 5, 8, 7]</code>. At the root, stop. Three swaps for a tree of height 2 — at most one per level.</p>
            <p>The worst case is a new minimum, which travels the full height: <code>⌊log₂ n⌋</code> swaps, each a constant-time comparison and exchange. That is <code>O(log n)</code> time and <code>O(1)</code> extra space. The amortised cost of a sequence of inserts is also <code>O(log n)</code> each; the array may need to grow, but doubling makes the copy cost amortised constant per insert.</p>
          `,
        },
        {
          kind: "concept",
          title: "What it costs, and where it breaks",
          body: `
            <p><code>peek</code> is <code>O(1)</code>: read index 0. <code>push</code> is <code>O(log n)</code> because of sift-up. <code>pop</code> is <code>O(log n)</code> because the last element moves to the root and sifts down. Building a heap from <code>n</code> arbitrary values is <code>O(n)</code>, which the next lesson derives. Memory is one array of <code>n</code> values and no per-node objects, which is why a heap of a million integers costs about eight megabytes rather than the tens of megabytes a pointer tree would.</p>
            <p>The classic bug is using the wrong child index. <code>2i + 1</code> and <code>2i + 2</code> are correct for 0-based arrays; 1-based formulas are <code>2i</code> and <code>2i + 1</code>. Mixing them produces a heap that looks almost right and fails on the last few nodes, which is worse than failing immediately.</p>
            <p>The second bug is a comparison that ignores equality. A parent equal to its child satisfies <code>≤</code>, so no swap is needed; using <code>&lt;</code> in the loop condition is fine, but a comparator that returns true on equality can loop forever if the swap does not change the order. The third is a max-heap implemented by negating values: it works for numbers and breaks for anything else, and it makes the code unreadable. Store a comparator or a sign flag instead.</p>
            <p>The structural limitation is the one worth stating out loud: a heap cannot answer \"is this value present?\" without scanning, cannot iterate in sorted order without destroying itself, and cannot find the second smallest in <code>O(1)</code> — that is the smaller of the root's two children, but the third smallest may be anywhere below. If a workload needs those queries, it needs a balanced search tree, not a heap.</p>
          `,
        },
        {
          kind: "visual",
          title: "The array is the tree",
          frames: [
            {
              id: "f1",
              kind: "heap",
              caption:
                "A min-heap is one array: index 0 holds 1 and its children hold 3 and 2, both larger, so the root is the minimum.",
              state: {
                kind: "heap",
                values: [1, 3, 2, 7, 4, 5, 8],
                highlight: [0],
              },
            },
            {
              id: "f2",
              kind: "heap",
              caption:
                "Insert 0: sift-up swaps it past 7, past 3, past 1, and it lands at the root — at most one swap per level.",
              state: {
                kind: "heap",
                values: [0, 1, 2, 3, 4, 5, 8, 7],
                highlight: [0],
              },
            },
          ],
        },
        {
          kind: "code",
          title: "Min heap (array)",
          language: "javascript",
          starter: `class MinHeap {
  constructor() { this.h = []; }

  push(x) {
    // TODO: append, then sift up while smaller than the parent.
  }

  pop() {
    // TODO: take the root, move the last element up, sift down.
    return null;
  }

  peek() { return this.h[0]; }
}

const h = new MinHeap();
h.push(3); h.push(1); h.push(2);
console.log(h.peek());`,
          solution: `class MinHeap {
  constructor() { this.h = []; }

  push(x) {
    this.h.push(x);
    let i = this.h.length - 1;
    while (i > 0) {
      const p = Math.floor((i - 1) / 2);
      if (this.h[p] <= this.h[i]) break;
      [this.h[i], this.h[p]] = [this.h[p], this.h[i]];
      i = p;
    }
  }

  pop() {
    if (this.h.length === 0) return null;
    const top = this.h[0];
    const last = this.h.pop();
    if (this.h.length > 0) {
      this.h[0] = last;
      let i = 0;
      while (true) {
        const l = 2 * i + 1, r = 2 * i + 2;
        let smallest = i;
        if (l < this.h.length && this.h[l] < this.h[smallest]) smallest = l;
        if (r < this.h.length && this.h[r] < this.h[smallest]) smallest = r;
        if (smallest === i) break;
        [this.h[i], this.h[smallest]] = [this.h[smallest], this.h[i]];
        i = smallest;
      }
    }
    return top;
  }

  peek() { return this.h[0]; }
}

const h = new MinHeap();
h.push(3); h.push(1); h.push(2);
console.log(h.peek()); // 1`,
          tests: [
            {
              input: "const h=new MinHeap(); h.push(5); h.push(1); h.peek()",
              expected: "1",
            },
            {
              input:
                "const h=new MinHeap(); h.push(5); h.push(1); h.push(9); h.peek()",
              expected: "1",
            },
            {
              input:
                "const h=new MinHeap(); [3,1,2].forEach(x=>h.push(x)); h.pop()",
              expected: "1",
            },
            {
              input:
                "const h=new MinHeap(); [3,1,2].forEach(x=>h.push(x)); h.pop(); h.peek()",
              expected: "2",
            },
            {
              input:
                "const h=new MinHeap(); [5,4,3,2,1].forEach(x=>h.push(x)); [h.pop(),h.pop(),h.pop()]",
              expected: "[1,2,3]",
            },
            { input: "const h=new MinHeap(); h.pop()", expected: "null" },
            {
              input: "const h=new MinHeap(); h.push(2); h.pop(); h.peek()",
              expected: "undefined",
            },
            {
              input:
                "const h=new MinHeap(); [2,2,1].forEach(x=>h.push(x)); [h.pop(),h.pop()]",
              expected: "[1,2]",
            },
          ],
        },
        {
          kind: "your_turn",
          prompt:
            "A heap keeps only the parent-child invariant, not a full ordering. Explain why that weaker invariant is enough for `peek` and `pop`, and give a query a heap cannot answer that a balanced BST can.",
        },
        {
          kind: "recap",
          points: [
            "A min-heap satisfies parent ≤ children; the root is the minimum, and siblings are unordered.",
            "A complete tree maps to an array with parent ⌊(i−1)/2⌋ and children 2i+1, 2i+2, giving height ⌊log₂ n⌋.",
            "Insert appends then sifts up one root path: O(log n) time, O(1) extra space.",
            "A heap cannot search, iterate in order, or find the kth smallest cheaply; that is the price of O(1) minimum access.",
          ],
        },
      ],
      sources: [
        {
          label: "VisuAlgo — Binary Heap",
          url: "https://visualgo.net/en/heap",
        },
        {
          label: "Open Data Structures, ch. 10 — Heaps",
          url: "https://opendatastructures.org/ods-java/10_Heaps.html",
        },
      ],
      attribution:
        "Synthesis of VisuAlgo's heap visualisation and Open Data Structures ch. 10 (Morin) on the heap property, array encoding and sift-up.",
    },
    {
      slug: "heap-operations",
      title: "Heapify and build-heap",
      sections: [
        {
          kind: "scenario",
          title: "The problem",
          body: `
            <p>A monitoring pipeline receives a batch of one million latency samples every minute and needs the 100 slowest for an alerting dashboard. The samples arrive as a plain array, not as a heap. Two approaches are on the table: insert all one million values into an empty heap one at a time, or heapify the array in place and pop 100 times.</p>
            <p>The first is <code>O(n log n)</code>; the second is <code>O(n)</code> plus <code>O(k log n)</code>. At a million samples per minute, the difference is the difference between a pipeline that keeps up and one that falls behind. The reason the second is linear is not obvious — the loop runs <code>n/2</code> times and each call can walk a full height — and deriving it is the point of this lesson.</p>
          `,
        },
        {
          kind: "concept",
          title: "Sift-down and the heapify precondition",
          body: `
            <p>Sift-down (also called heapify) restores the property at a node whose two subtrees are already valid heaps. Compare the node with its two children, swap with the smaller one if either is smaller, and repeat at the child. The loop stops at a leaf or when the node is already the smallest of the three.</p>
            <p>Trace sift-down at index 0 of <code>[9, 3, 2, 7, 4, 5, 8]</code>. Children of 9 are 3 and 2; the smaller is 2 at index 2, so swap → <code>[2, 3, 9, 7, 4, 5, 8]</code>. Now at index 2, children are 5 and 8; 9 is smaller than both, so stop. One swap. Now trace <code>[9, 1, 2, 3, 4, 5, 6]</code>: children of 9 are 1 and 2, swap with 1 → <code>[1, 9, 2, 3, 4, 5, 6]</code>; at index 1, children are 3 and 4, swap with 3 → <code>[1, 3, 2, 9, 4, 5, 6]</code>; at index 3, no children, stop. Two swaps, one per level.</p>
            <p>The precondition matters: sift-down assumes both child subtrees are already heaps. That is why build-heap processes indices from the last parent down to the root, never the other way. Leaves (indices <code>⌊n/2⌋</code> to <code>n − 1</code>) are trivially valid heaps, so the loop starts at <code>⌊n/2⌋ − 1</code>, the last node with a child.</p>
          `,
        },
        {
          kind: "concept",
          title: "Why build-heap is O(n), not O(n log n)",
          body: `
            <p>The loop makes <code>n/2</code> calls and each call costs at most the height of its subtree, so the naive bound is <code>O(n log n)</code>. That bound is correct but loose, because most nodes are near the bottom and have almost no height. Summing the actual work gives the tight answer.</p>
            <p>In a complete tree, the number of nodes at height <code>h</code> is at most <code>⌈n / 2<sup>h+1</sup>⌉</code>, and sifting such a node down costs at most <code>h</code> swaps. So the total is bounded by <code>Σ<sub>h≥0</sub> (n / 2<sup>h+1</sup>) · h = (n/2) · Σ<sub>h≥0</sub> h / 2<sup>h</sup></code>. The sum <code>Σ h/2<sup>h</sup></code> converges to 2 (it is the derivative of the geometric series at <code>x = 1/2</code>), so the total is at most <code>n</code>. Linear.</p>
            <p>Trace <code>[4, 10, 3, 5, 1]</code>, <code>n = 5</code>, so the loop starts at index 1. Index 1 (value 10) has children 5 and 1; swap with 1 → <code>[4, 1, 3, 5, 10]</code>. Index 0 (value 4) has children 1 and 3; swap with 1 → <code>[1, 4, 3, 5, 10]</code>; at index 1, children 5 and 10, 4 is smaller, stop. Result <code>[1, 4, 3, 5, 10]</code>, a valid min-heap. Four comparisons for five elements, and the two leaves were never touched.</p>
            <p>The intuition behind the sum is that the expensive nodes are rare. Half the nodes are leaves and cost nothing; a quarter have height 1; an eighth have height 2. The work is dominated by the cheap bottom layers, which is the opposite of a top-down build where the expensive nodes are the many leaves being inserted at full depth.</p>
          `,
        },
        {
          kind: "concept",
          title: "Heap sort, and why it is not the default sort",
          body: `
            <p>Build a max-heap in <code>O(n)</code>, then repeatedly swap the root (the maximum) with the last element, shrink the heap by one, and sift the new root down. Each of the <code>n</code> extractions costs <code>O(log n)</code>, so the total is <code>O(n log n)</code> time and <code>O(1)</code> extra space. That combination — worst-case <code>O(n log n)</code> with no recursion and no allocation — is unique among the comparison sorts.</p>
            <p>Its weakness is the constant factor and cache behaviour. Sift-down jumps around the array by factors of two, so heap sort touches memory in a pattern that defeats the prefetcher; merge sort and quicksort scan contiguous runs. In practice heap sort is roughly two to three times slower than quicksort on arrays that fit in cache, which is why standard libraries use it as a fallback rather than a default. Introsort is exactly that: quicksort until the recursion gets too deep, then heap sort to guarantee the bound.</p>
            <p>Heap sort is also not stable. Swapping the root to the end moves equal elements past each other, and the sift-down does the same inside the heap. If equal keys must keep their input order, heap sort is the wrong tool, and a merge sort is the right one.</p>
          `,
        },
        {
          kind: "concept",
          title: "What it costs, and where it breaks",
          body: `
            <p>Build-heap is <code>O(n)</code> time and <code>O(1)</code> extra space in place. A single sift-down is <code>O(log n)</code>. Pop is <code>O(log n)</code> because it is a sift-down from the root. Decreasing a key in place is <code>O(log n)</code> via sift-up, which is the operation Dijkstra's algorithm relies on when it relaxes an edge.</p>
            <p>The first bug is starting the build loop at <code>n − 1</code> instead of <code>⌊n/2⌋ − 1</code>. Sifting leaves does nothing, so it is merely wasted work — but starting at 0 and going up processes parents before their subtrees are valid, producing an array that is not a heap. Direction matters as much as the bounds.</p>
            <p>The second bug is a sift-down that swaps with the left child whenever the left is smaller, without comparing the right. That produces a valid-looking heap on many inputs and fails when the right child is the true minimum. The third is forgetting to shrink the heap size in heap sort: after the swap, the last element is sorted and must be excluded from the sift, or it gets pulled back into the heap and the sort loops.</p>
            <p>The fourth is a claim rather than a bug: \"build-heap is <code>O(n log n)</code>\" is a common interview answer. It is a valid upper bound and a wrong tight bound, and the derivation above is the difference. The same distinction separates \"push <code>n</code> times\" from \"heapify\" in any performance discussion.</p>
          `,
        },
        {
          kind: "visual",
          title: "Build a heap from an unsorted array",
          frames: [
            {
              id: "f1",
              kind: "heap",
              caption:
                "Start: an arbitrary array — the root is not the minimum yet, so finding the earliest deadline is a scan.",
              state: {
                kind: "heap",
                values: [4, 10, 3, 5, 1],
                highlight: [0],
              },
            },
            {
              id: "f2",
              kind: "heap",
              caption:
                "Sift-down from the last parent pulls the smallest value to the root; the heap property now holds, in linear time.",
              state: {
                kind: "heap",
                values: [1, 4, 3, 5, 10],
                highlight: [0],
              },
            },
          ],
        },
        {
          kind: "code",
          title: "Build heap and heap sort",
          language: "javascript",
          starter: `function siftDown(arr, i, n) {
  // TODO: swap with the smaller child until the node is a valid parent.
}

function buildHeap(arr) {
  // TODO: sift down from the last parent to the root.
  return arr;
}

function heapSort(arr) {
  // TODO: build a max-heap, then extract the max to the end.
  return arr;
}

console.log(buildHeap([4, 10, 3, 5, 1]));`,
          solution: `function siftDown(arr, i, n) {
  while (true) {
    const l = 2 * i + 1, r = 2 * i + 2;
    let smallest = i;
    if (l < n && arr[l] < arr[smallest]) smallest = l;
    if (r < n && arr[r] < arr[smallest]) smallest = r;
    if (smallest === i) break;
    [arr[i], arr[smallest]] = [arr[smallest], arr[i]];
    i = smallest;
  }
}

function buildHeap(arr) {
  const n = arr.length;
  for (let i = Math.floor(n / 2) - 1; i >= 0; i--) {
    siftDown(arr, i, n);
  }
  return arr;
}

function heapSort(arr) {
  const n = arr.length;
  for (let i = Math.floor(n / 2) - 1; i >= 0; i--) {
    siftDownMax(arr, i, n);
  }
  for (let end = n - 1; end > 0; end--) {
    [arr[0], arr[end]] = [arr[end], arr[0]];
    siftDownMax(arr, 0, end);
  }
  return arr;
}

function siftDownMax(arr, i, n) {
  while (true) {
    const l = 2 * i + 1, r = 2 * i + 2;
    let largest = i;
    if (l < n && arr[l] > arr[largest]) largest = l;
    if (r < n && arr[r] > arr[largest]) largest = r;
    if (largest === i) break;
    [arr[i], arr[largest]] = [arr[largest], arr[i]];
    i = largest;
  }
}

console.log(buildHeap([4, 10, 3, 5, 1])); // [1, 4, 3, 5, 10]`,
          tests: [
            { input: "buildHeap([])", expected: "[]" },
            { input: "buildHeap([1])", expected: "[1]" },
            { input: "buildHeap([4,10,3,5,1])[0]", expected: "1" },
            { input: "buildHeap([5,4,3,2,1])[0]", expected: "1" },
            { input: "buildHeap([1,2,3,4,5])[0]", expected: "1" },
            {
              input:
                "(function(){const a=buildHeap([7,1,9,2,8,3]);return a.every((v,i)=>{const l=2*i+1,r=2*i+2;return (l>=a.length||a[i]<=a[l])&&(r>=a.length||a[i]<=a[r]);})})()",
              expected: "true",
            },
            { input: "heapSort([])", expected: "[]" },
            { input: "heapSort([5,4,3,2,1])", expected: "[1,2,3,4,5]" },
            { input: "heapSort([3,1,2,1])", expected: "[1,1,2,3]" },
            {
              input: "heapSort([9,8,7,6,5,4,3,2,1,0])",
              expected: "[0,1,2,3,4,5,6,7,8,9]",
            },
          ],
        },
        {
          kind: "your_turn",
          prompt:
            "Sum the work of build-heap by height and show it is O(n). Then explain why pushing n elements one at a time cannot use the same argument.",
        },
        {
          kind: "recap",
          points: [
            "Sift-down assumes both child subtrees are heaps, so build-heap must run bottom-up from the last parent.",
            "Build-heap is O(n): half the nodes are leaves, and the sum Σ h/2^h converges to a constant.",
            "Heap sort is O(n log n) worst case with O(1) extra space, but it is unstable and cache-unfriendly.",
            "Decrease-key is sift-up in O(log n), which is the operation Dijkstra and schedulers need.",
          ],
        },
      ],
      sources: [
        {
          label: "Open Data Structures, ch. 10 — Heaps",
          url: "https://opendatastructures.org/ods-java/10_Heaps.html",
        },
        {
          label: "Princeton Algorithms, 2.4 — Priority Queues",
          url: "https://algs4.cs.princeton.edu/24pq/",
        },
      ],
      attribution:
        "Synthesis of Open Data Structures ch. 10 (Morin) on heapify and the linear build, and Princeton's 2.4 material on priority queues and heap sort.",
    },
    {
      slug: "top-k",
      title: "Top-K problems",
      sections: [
        {
          kind: "scenario",
          title: "The problem",
          body: `
            <p>A social feed has 50 million posts and needs the 20 with the highest engagement score. Sorting all 50 million is <code>O(n log n)</code> and needs memory for the full sorted array. A streaming version has it worse: posts arrive one at a time, so there is no array to sort and the total count is not known in advance.</p>
            <p>Both versions have the same answer: keep a heap of exactly <code>k</code> elements, and use the <em>opposite</em> heap from the one intuition suggests. To keep the <code>k</code> largest, keep a min-heap of size <code>k</code> — the root is the weakest member of the current top set, which makes it the one to evict. That inversion is the whole trick, and it is where most implementations go wrong.</p>
          `,
        },
        {
          kind: "concept",
          title: "A bounded min-heap for the k largest",
          body: `
            <p>Process each value once. Push it. If the heap now holds more than <code>k</code> values, pop the minimum. After the stream ends, the heap contains exactly the <code>k</code> largest values seen, and the root is the smallest of them — the kth largest overall.</p>
            <p>Trace <code>[3, 2, 1, 5, 6, 4]</code> with <code>k = 2</code>. Push 3 → <code>[3]</code>. Push 2 → <code>[2, 3]</code>. Push 1 → <code>[1, 2, 3]</code>, size 3 &gt; 2, pop 1 → <code>[2, 3]</code>. Push 5 → <code>[2, 3, 5]</code>, pop 2 → <code>[3, 5]</code>. Push 6 → <code>[3, 5, 6]</code>, pop 3 → <code>[5, 6]</code>. Push 4 → <code>[4, 5, 6]</code>, pop 4 → <code>[5, 6]</code>. The heap holds <code>{5, 6}</code> and its root 5 is the 2nd largest. The three values that were evicted (1, 2, 3) were each smaller than both survivors at the moment of eviction, so none could be in the final top two.</p>
            <p>Why a min-heap rather than a max-heap? The element to discard is the smallest of the current candidates. A min-heap exposes exactly that in <code>O(1)</code> and removes it in <code>O(log k)</code>. A max-heap would expose the largest, which is the one value guaranteed to stay — the opposite of what the eviction needs. For the <code>k</code> smallest, the reasoning flips and a max-heap of size <code>k</code> is correct.</p>
          `,
        },
        {
          kind: "concept",
          title: "The cost, and the alternatives",
          body: `
            <p>Each of the <code>n</code> values costs one push and at most one pop, both <code>O(log k)</code>, so the total is <code>O(n log k)</code> time and <code>O(k)</code> space. For <code>k = 20</code> and <code>n = 50</code> million, <code>log₂ 20 ≈ 4.3</code>, so the heap work is about 200 million comparisons — large but linear-ish in <code>n</code>, and independent of <code>n</code> in memory. Sorting would be <code>n log₂ n ≈ 1.3</code> billion comparisons plus 50 million elements of memory.</p>
            <p>Quickselect is the other standard answer: partition around a pivot until the kth element lands in place, which is <code>O(n)</code> average and <code>O(n²)</code> worst case. It needs the whole array in memory and mutates it, so it is a batch algorithm, not a streaming one. The heap version is the only one of the two that works when values arrive over time and the input cannot be revisited.</p>
            <p>For frequency-based problems, count first. \"Top k frequent elements\" is a hash map from value to count, then the same bounded heap over the distinct values: <code>O(n)</code> to count, <code>O(d log k)</code> to select, where <code>d</code> is the number of distinct values. Bucket sort by count can make the selection <code>O(n)</code> when counts are bounded by <code>n</code>, at the cost of an array of <code>n + 1</code> buckets.</p>
          `,
        },
        {
          kind: "concept",
          title: "Median from a stream: two heaps",
          body: `
            <p>The median needs the middle of the sorted order, which is two top-k problems at once: the largest of the lower half and the smallest of the upper half. Keep a max-heap for the lower half and a min-heap for the upper half, with the invariant that their sizes differ by at most one and every value in the lower heap is ≤ every value in the upper heap.</p>
            <p>Insert: push into the lower heap, move its maximum into the upper heap, and if the upper heap is now larger, move its minimum back. That three-step dance restores both invariants in <code>O(log n)</code>. Median: if the sizes are equal, average the two roots; otherwise take the root of the larger heap. Both are <code>O(1)</code>.</p>
            <p>Trace the stream <code>[5, 15, 1, 3]</code>. Insert 5 → lower <code>[5]</code>, upper <code>[]</code>, median 5. Insert 15 → lower <code>[5, 15]</code>, move max 15 to upper → lower <code>[5]</code>, upper <code>[15]</code>, median <code>(5 + 15)/2 = 10</code>. Insert 1 → lower <code>[1, 5]</code>, move max 5 to upper → lower <code>[1]</code>, upper <code>[5, 15]</code>, sizes 1 and 2, so move min 5 back → lower <code>[1, 5]</code>, upper <code>[15]</code>, median 5. Insert 3 → lower <code>[1, 3, 5]</code>, move max 5 to upper → lower <code>[1, 3]</code>, upper <code>[5, 15]</code>, median <code>(3 + 5)/2 = 4</code>. The true sorted stream is <code>[1, 3, 5, 15]</code>, whose median is 4.</p>
            <p>The invariant \"every lower value ≤ every upper value\" is what makes the roots the middle pair. It is maintained by always routing through the other heap rather than pushing directly, which is why the insert is three operations and not one.</p>
          `,
        },
        {
          kind: "concept",
          title: "What it costs, and where it breaks",
          body: `
            <p>Top-k largest: <code>O(n log k)</code> time, <code>O(k)</code> space. Top-k frequent: <code>O(n + d log k)</code>. Streaming median: <code>O(log n)</code> per insert, <code>O(1)</code> per query, <code>O(n)</code> space. All three are dominated by the heap height, which is <code>log k</code> rather than <code>log n</code> — the bounded size is the performance win, not the heap itself.</p>
            <p>The first bug is the inverted heap: using a max-heap for the k largest keeps the k <em>smallest</em>, and the code looks correct until the data is not sorted. The second is popping before pushing when the heap is already full, which evicts a value before the new one has a chance to be compared — the result depends on insertion order in a way that is wrong for some inputs. Push first, then pop if oversized.</p>
            <p>The third is an off-by-one in the final answer: the root of a size-<code>k</code> min-heap is the kth largest, not the largest. Returning <code>heap[0]</code> when the caller asked for the maximum returns the wrong value; the maximum is the largest element in the heap, which is not at a fixed index. For \"kth largest\" the root is right; for \"the k largest, sorted\" the heap must be drained, which costs <code>O(k log k)</code> and loses the streaming property.</p>
            <p>The fourth is the median invariant. Pushing directly into whichever heap looks appropriate, without the rebalancing moves, lets the sizes drift and the roots stop being the middle pair. The sizes must be checked after every insert, and the cross-heap ordering must be restored before the sizes are compared.</p>
          `,
        },
        {
          kind: "visual",
          title: "Bounded min-heap for the K largest",
          frames: [
            {
              id: "f1",
              kind: "heap",
              caption:
                "K = 2, stream [3, 1]: the heap holds the two largest seen, smallest (1) at the root.",
              state: { kind: "heap", values: [1, 3], highlight: [0] },
            },
            {
              id: "f2",
              kind: "heap",
              caption:
                "Insert 4: push, then pop the min — the heap becomes [3, 4], holding the two largest so far.",
              state: { kind: "heap", values: [3, 4], highlight: [0] },
            },
            {
              id: "f3",
              kind: "heap",
              caption:
                "Insert 5: push, then pop the min (3) — the heap becomes [4, 5].",
              state: { kind: "heap", values: [4, 5], highlight: [0] },
            },
          ],
        },
        {
          kind: "code",
          title: "Kth largest and a streaming median",
          language: "javascript",
          starter: `class Heap {
  constructor(cmp) {
    this.a = [];
    this.cmp = cmp; // true when a should sit above b
  }
  get size() { return this.a.length; }
  peek() { return this.a[0]; }
  push(x) {
    // TODO: append, then sift up with cmp.
  }
  pop() {
    // TODO: take the root, move the last element up, sift down.
    return null;
  }
}

function kthLargest(nums, k) {
  // TODO: min-heap of size k; return its root at the end.
  return null;
}

class MedianFinder {
  constructor() {
    // TODO: max-heap for the lower half, min-heap for the upper half.
  }
  addNum(x) {}
  findMedian() { return null; }
}

console.log(kthLargest([3, 2, 1, 5, 6, 4], 2));`,
          solution: `class Heap {
  constructor(cmp) {
    this.a = [];
    this.cmp = cmp;
  }
  get size() { return this.a.length; }
  peek() { return this.a[0]; }
  push(x) {
    this.a.push(x);
    let i = this.a.length - 1;
    while (i > 0) {
      const p = Math.floor((i - 1) / 2);
      if (!this.cmp(this.a[i], this.a[p])) break;
      [this.a[i], this.a[p]] = [this.a[p], this.a[i]];
      i = p;
    }
  }
  pop() {
    const top = this.a[0];
    const last = this.a.pop();
    if (this.a.length > 0) {
      this.a[0] = last;
      let i = 0;
      while (true) {
        const l = 2 * i + 1, r = 2 * i + 2;
        let best = i;
        if (l < this.a.length && this.cmp(this.a[l], this.a[best])) best = l;
        if (r < this.a.length && this.cmp(this.a[r], this.a[best])) best = r;
        if (best === i) break;
        [this.a[i], this.a[best]] = [this.a[best], this.a[i]];
        i = best;
      }
    }
    return top;
  }
}

function kthLargest(nums, k) {
  const heap = new Heap((a, b) => a < b);
  for (const x of nums) {
    heap.push(x);
    if (heap.size > k) heap.pop();
  }
  return heap.size > 0 ? heap.peek() : null;
}

class MedianFinder {
  constructor() {
    this.low = new Heap((a, b) => a > b);  // max-heap
    this.high = new Heap((a, b) => a < b); // min-heap
  }
  addNum(x) {
    this.low.push(x);
    this.high.push(this.low.pop());
    if (this.high.size > this.low.size) {
      this.low.push(this.high.pop());
    }
  }
  findMedian() {
    if (this.low.size > this.high.size) return this.low.peek();
    return (this.low.peek() + this.high.peek()) / 2;
  }
}

console.log(kthLargest([3, 2, 1, 5, 6, 4], 2)); // 5`,
          tests: [
            { input: "kthLargest([3,2,1,5,6,4], 1)", expected: "6" },
            { input: "kthLargest([3,2,1,5,6,4], 2)", expected: "5" },
            { input: "kthLargest([3,2,1,5,6,4], 6)", expected: "1" },
            { input: "kthLargest([1], 1)", expected: "1" },
            { input: "kthLargest([2,2,2], 2)", expected: "2" },
            { input: "kthLargest([-1,-2,-3], 1)", expected: "-1" },
            { input: "kthLargest([5,1,9,3,7], 3)", expected: "5" },
            {
              input:
                "(function(){const m=new MedianFinder();[5,15,1,3].forEach(x=>m.addNum(x));return m.findMedian();})()",
              expected: "4",
            },
            {
              input:
                "(function(){const m=new MedianFinder();[1,2].forEach(x=>m.addNum(x));return m.findMedian();})()",
              expected: "1.5",
            },
            {
              input:
                "(function(){const m=new MedianFinder();[7].forEach(x=>m.addNum(x));return m.findMedian();})()",
              expected: "7",
            },
          ],
        },
        {
          kind: "your_turn",
          prompt:
            "Explain why the k largest need a min-heap of size k and not a max-heap. Then show why the streaming median needs both a max-heap and a min-heap rather than one heap of all values.",
        },
        {
          kind: "recap",
          points: [
            "Keep a min-heap of size k for the k largest; its root is the kth largest and the eviction candidate.",
            "Push then pop when oversized; the cost is O(n log k) time and O(k) space, independent of n in memory.",
            "Top-k frequent is count with a hash map, then the same bounded heap over the distinct values.",
            "Streaming median uses a max-heap for the lower half and a min-heap for the upper half, rebalanced so their sizes differ by at most one.",
          ],
        },
      ],
      sources: [
        {
          label: "GeeksforGeeks — Find k most frequent in linear time",
          url: "https://www.geeksforgeeks.org/find-k-most-frequent-in-linear-time/",
        },
        {
          label: "VisuAlgo — Binary Heap",
          url: "https://visualgo.net/en/heap",
        },
      ],
      attribution:
        "Synthesis of GeeksforGeeks' top-k frequency walkthrough and VisuAlgo's heap visualisation, with the bounded-heap and two-heap median arguments derived here.",
    },
  ],
  interviewByte: {
    shape: "Find the K largest elements in an array.",
    strongAnswer:
      "Min-heap of size K, O(n log K) time, O(K) space. Mention quickselect O(n) average as an alternative.",
    trap: "Sorting the whole array (O(n log n)) when only K are needed.",
  },
  recap: [
    "Heap: complete tree, O(1) min/max, O(log n) insert/remove.",
    "Build heap in O(n).",
    "Top-K: min-heap of size K.",
  ],
  attribution:
    "Synthesis of VisuAlgo, Open Data Structures ch. 10, Princeton 2.4 and GeeksforGeeks.",
};
