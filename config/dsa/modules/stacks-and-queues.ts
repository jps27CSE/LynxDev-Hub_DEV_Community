import type { DsaModule } from "../types";

export const stacksAndQueuesModule: DsaModule = {
  slug: "stacks-and-queues",
  order: 9,
  part: 1,
  partTitle: "Core data structures",
  title: "Stacks & Queues",
  description: "Stack, queue, deque, monotonic stack, and LRU cache.",
  kind: "lesson",
  story:
    "Undo, parsing, BFS, rate limiting — stacks and queues are the control flow of algorithms.",
  chapters: [
    { slug: "stack", title: "Stack", lessonSlug: "stack" },
    { slug: "queue", title: "Queue", lessonSlug: "queue" },
    {
      slug: "monotonic",
      title: "Monotonic stack",
      lessonSlug: "monotonic-stack",
    },
    { slug: "lru", title: "LRU cache", lessonSlug: "lru-cache" },
  ],
  lessons: [
    {
      slug: "stack",
      title: "Stack (LIFO)",
      sections: [
        {
          kind: "scenario",
          title: "The problem",
          body: `
            <p>A trading dashboard shows the running minimum price since the session opened. Traders can also undo the last tick when a trade is corrected, and the dashboard must restore the previous minimum. Undo is last-in-first-out: the most recent tick is the one removed.</p>
            <p>The naive design keeps one <code>min</code> variable, updated on every push. It works until the first pop of the minimum. Remove the 1 from <code>[3, 1, 2]</code> and the true minimum is 3, but the variable still says 1, and there is no record of what came before. Recomputing by scanning the whole history is <code>O(n)</code> per pop, which is exactly the work the stack was supposed to avoid.</p>
          `,
        },
        {
          kind: "concept",
          title: "One door: the top",
          body: `
            <p>A stack exposes three operations. <code>push</code> adds an element at the top, <code>pop</code> removes and returns the top, and <code>peek</code> reads it without removing. All three are <code>O(1)</code>. The bottom is sealed: you cannot remove the first element without removing everything above it. That restriction is the whole point — it is what makes the order predictable.</p>
            <p>An array implements a stack directly when the top is the <em>end</em>: <code>push</code> and <code>pop</code> touch one slot and adjust the length. Using the front instead (<code>unshift</code> and <code>shift</code>) moves every remaining element down one slot, so each operation is <code>O(n)</code>. The same data structure is fast or slow depending only on which end you call the top.</p>
            <p>Array growth is amortised. When the backing store is full, the engine allocates a larger block — typically double — and copies the live elements. A single push can therefore cost <code>O(n)</code>, but <code>n</code> pushes cost <code>O(n)</code> in total, because the copies at sizes 1, 2, 4, … sum to less than <code>2n</code>. That is <code>O(1)</code> amortised, not <code>O(1)</code> worst case.</p>
            <p>A linked list is the other implementation: push allocates a node at the head, pop unlinks it. Both are <code>O(1)</code> worst case with no doubling spike, but every node is a separate allocation and traversal loses the array's locality. Either is correct; the array is usually faster for small values, the list avoids the occasional copy.</p>
          `,
        },
        {
          kind: "visual",
          title: "Stack push/pop",
          frames: [
            {
              id: "f1",
              kind: "stack",
              caption: "Stack: [1, 2]. Top is 2.",
              state: { kind: "stack", values: [1, 2], highlight: 1 },
            },
            {
              id: "f2",
              kind: "stack",
              caption: "Push 3 → [1, 2, 3].",
              state: { kind: "stack", values: [1, 2, 3], highlight: 2 },
            },
            {
              id: "f3",
              kind: "stack",
              caption: "Pop → [1, 2]. Returned 3.",
              state: { kind: "stack", values: [1, 2], highlight: 1 },
            },
          ],
        },
        {
          kind: "concept",
          title: "A trace, and why order matters",
          body: `
            <p>Trace <code>[3, 1, 2]</code>. Push 3 → <code>[3]</code>. Push 1 → <code>[3, 1]</code>. Push 2 → <code>[3, 1, 2]</code>. Pop returns 2 and leaves <code>[3, 1]</code>. Peek returns 1 without changing the stack. The element removed is always the one pushed most recently among those still present.</p>
            <p>Bracket matching is the canonical use. Scan <code>{[()]}</code>. Push <code>{</code>, push <code>[</code>, push <code>(</code>. A <code>)</code> arrives: the top is <code>(</code>, it matches, so pop. A <code>]</code> arrives: the top is <code>[</code>, pop. A <code>}</code> arrives: the top is <code>{</code>, pop. The stack is empty at the end, so the input is valid. If a closer arrives when the stack is empty, or the top is a different opener, the input is invalid immediately. If the scan ends with anything left on the stack, it is also invalid.</p>
            <p>A counter of openers minus closers is not enough. The string <code>)(</code> ends with a balance of zero but is invalid, because the closer arrives with nothing open. The stack remembers <em>order</em>; a counter only remembers <em>balance</em>.</p>
          `,
        },
        {
          kind: "concept",
          title: "Min stack: store the answer, do not recompute it",
          body: `
            <p>Keep two stacks. <code>data</code> holds the values. <code>mins</code> holds, at every depth, the smallest value currently in <code>data</code> at that depth or below. On push, push <code>x</code> onto <code>data</code> and push <code>min(x, mins.top)</code> onto <code>mins</code> — or <code>x</code> itself when <code>mins</code> is empty. On pop, pop both. <code>getMin</code> reads <code>mins.top</code>.</p>
            <p>The invariant is: <code>mins</code> has exactly the same height as <code>data</code>, and <code>mins[k]</code> is the minimum of <code>data[0..k]</code>. Because the invariant is restored on every push and every pop, the top of <code>mins</code> is always the current minimum.</p>
            <p>Trace <code>[3, 1, 2]</code>. Push 3 → data <code>[3]</code>, mins <code>[3]</code>. Push 1 → data <code>[3, 1]</code>, mins <code>[3, 1]</code>. Push 2 → data <code>[3, 1, 2]</code>, mins <code>[3, 1, 1]</code>, because <code>min(2, 1) = 1</code>. <code>getMin</code> returns 1. Pop → data <code>[3, 1]</code>, mins <code>[3, 1]</code>, <code>getMin</code> returns 1. Pop again → data <code>[3]</code>, mins <code>[3]</code>, <code>getMin</code> returns 3. The previous minimum came back because it was stored, not recomputed.</p>
            <p>Duplicates are where the invariant is usually lost. Pushing another 1 when the minimum is already 1 must push another 1, so that popping one leaves the other. If the implementation pushes only on a strict improvement, <code>mins</code> becomes shorter than <code>data</code>, and a later pop either reads the wrong minimum or pops an empty array.</p>
          `,
        },
        {
          kind: "concept",
          title: "What it costs, and where it breaks",
          body: `
            <p><code>push</code>, <code>pop</code>, <code>peek</code> and <code>getMin</code> are all <code>O(1)</code>. Space is <code>O(n)</code> for <code>data</code> plus up to <code>O(n)</code> for <code>mins</code> — the second stack reaches full height when values arrive in non-increasing order, and stays at height 1 when they arrive in increasing order. The worst case is <code>2n</code>, not <code>n</code>, and that matters when a million-element history is held in memory.</p>
            <p>The amortised <code>O(1)</code> hides a real spike: one push in a doubling sequence copies the whole array. A latency-sensitive service can pre-size the array, accept the spike, or use a linked list. Amortised analysis describes a sequence of operations, not the worst single request.</p>
            <p>Failure modes: popping an empty stack returns <code>undefined</code> in JavaScript rather than throwing, so a caller that assumes a value silently corrupts its own state. Recursion uses the same structure as the call stack, and its depth is bounded by the engine — a few thousand to tens of thousands of frames depending on frame size — after which a <code>RangeError</code> is thrown. An unbounded push in a long-running process is a memory leak with a friendly name.</p>
            <p>Use a stack for undo, parsing, DFS, expression evaluation and backtracking. Do not use it for first-in-first-out work; that is the next lesson.</p>
          `,
        },
        {
          kind: "code",
          title: "Min stack",
          language: "javascript",
          starter: `class MinStack {
  constructor() {
    this.data = [];
    this.mins = [];
  }
  push(x) {}
  pop() {}
  top() {}
  getMin() {}
}

const s = new MinStack();
s.push(3); s.push(1); s.push(2);
console.log(s.getMin());`,
          solution: `class MinStack {
  constructor() {
    this.data = [];
    this.mins = [];
  }
  push(x) {
    this.data.push(x);
    const currentMin = this.mins.length === 0
      ? x
      : Math.min(x, this.mins[this.mins.length - 1]);
    this.mins.push(currentMin);
  }
  pop() {
    this.mins.pop();
    return this.data.pop();
  }
  top() {
    return this.data[this.data.length - 1];
  }
  getMin() {
    return this.mins[this.mins.length - 1];
  }
}

const s = new MinStack();
s.push(3); s.push(1); s.push(2);
console.log(s.getMin()); // 1`,
          tests: [
            {
              input: "const s = new MinStack(); s.push(5); s.getMin()",
              expected: "5",
            },
            {
              input:
                "const s = new MinStack(); s.push(3); s.push(1); s.push(2); s.getMin()",
              expected: "1",
            },
            {
              input:
                "const s = new MinStack(); s.push(2); s.push(1); s.pop(); s.getMin()",
              expected: "2",
            },
            {
              input:
                "const s = new MinStack(); s.push(1); s.push(1); s.pop(); s.getMin()",
              expected: "1",
            },
            {
              input:
                "const s = new MinStack(); s.push(2); s.push(1); s.pop(); s.top()",
              expected: "2",
            },
            {
              input: "const s = new MinStack(); s.push(7); s.pop()",
              expected: "7",
            },
          ],
        },
        {
          kind: "your_turn",
          prompt:
            "A single `min` variable is updated on push and fails on pop. Explain exactly which input breaks it, what the parallel `mins` stack stores at each depth, and why a strict `<` instead of `<=` loses the invariant when duplicates are pushed.",
        },
        {
          kind: "recap",
          points: [
            "A stack is LIFO: push, pop and peek touch only the top, all O(1).",
            "Array stacks are amortised O(1) because doubling copies sum to less than 2n; front operations are O(n).",
            "Bracket matching needs a stack, not a counter, because order matters and `)(` has balance zero.",
            "A min stack stores the running minimum per depth; duplicates require pushing on `<=` so pop restores the previous minimum.",
          ],
        },
      ],
      sources: [
        {
          label: "Open Data Structures, ch. 2 — Array-Based Lists",
          url: "https://opendatastructures.org/ods-java/2_Array_Based_Lists.html",
        },
        {
          label: "Princeton Algorithms, 1.3 — Stacks and Queues",
          url: "https://algs4.cs.princeton.edu/13stacks/",
        },
      ],
      attribution:
        "Synthesis of Open Data Structures ch. 2 (Morin) on array-backed stacks and Princeton's 1.3 material on the stack ADT and its applications.",
    },
    {
      slug: "queue",
      title: "Queue (FIFO)",
      sections: [
        {
          kind: "scenario",
          title: "The problem",
          body: `
            <p>A ride-hailing dispatcher processes requests in arrival order. At peak, one million requests sit in the queue. The obvious implementation is an array with <code>shift()</code>, and it works in a demo — until the queue is long. Removing the first element moves every remaining element down one slot, so dequeuing from a queue of one million performs 999,999 copies. A million such dequeues is roughly 5 × 10<sup>11</sup> element moves, and the dispatcher spends its time shifting memory instead of matching drivers.</p>
            <p>The fix is not a faster <code>shift</code>. It is a representation where the front is an index that advances, so removing an element is one increment. That structure is a ring buffer, and it is what a queue wants when the maximum size is known.</p>
          `,
        },
        {
          kind: "concept",
          title: "FIFO, and the ring buffer",
          body: `
            <p>A queue enqueues at the back and dequeues at the front. The first element in is the first out. A linked list with head and tail pointers implements this in <code>O(1)</code> per operation, at the cost of one allocation per element.</p>
            <p>A ring buffer implements it with a fixed array, a <code>head</code> index and a <code>size</code>. The back is <code>(head + size) % capacity</code>. Enqueue writes at that index and increments <code>size</code>. Dequeue reads <code>buffer[head]</code>, advances <code>head = (head + 1) % capacity</code>, and decrements <code>size</code>. Both operations are <code>O(1)</code>, with no shifting and no allocation after construction.</p>
            <p>The modulo is what makes it a ring: after the last slot, the next index is 0. Trace a buffer of capacity 3. Enqueue 1 and 2 → <code>head = 0</code>, <code>size = 2</code>, slots <code>[1, 2, _]</code>. Dequeue → returns 1, <code>head = 1</code>, <code>size = 1</code>. Enqueue 3 → back is <code>(1 + 1) % 3 = 2</code>, slots <code>[1, 2, 3]</code>. Enqueue 4 → back is <code>(1 + 2) % 3 = 0</code>, slots <code>[4, 2, 3]</code>. The logical order is now 2, 3, 4 even though 4 sits before 2 in memory. The buffer wrapped.</p>
            <p>Full and empty are the trap. With only <code>head</code> and <code>tail</code>, both states satisfy <code>head === tail</code>. Resolve it with a <code>size</code> counter, or keep one slot permanently empty so a capacity-<code>n</code> buffer holds <code>n − 1</code> elements. Without one of those, an enqueue into a full buffer silently overwrites the oldest element — which may be the desired policy, but it must be a decision rather than an accident.</p>
          `,
        },
        {
          kind: "visual",
          title: "Queue enqueue/dequeue",
          frames: [
            {
              id: "f1",
              kind: "queue",
              caption: "Queue: [1, 2]. Front is 1.",
              state: { kind: "queue", values: [1, 2], highlight: 0 },
            },
            {
              id: "f2",
              kind: "queue",
              caption: "Enqueue 3 → [1, 2, 3].",
              state: { kind: "queue", values: [1, 2, 3], highlight: 2 },
            },
            {
              id: "f3",
              kind: "queue",
              caption: "Dequeue → [2, 3]. Returned 1.",
              state: { kind: "queue", values: [2, 3], highlight: 0 },
            },
          ],
        },
        {
          kind: "concept",
          title: "Two stacks make a queue",
          body: `
            <p>When the only primitives available are stacks, a queue is still possible. Keep two stacks: <code>in</code> for enqueues and <code>out</code> for dequeues. Enqueue pushes onto <code>in</code>. Dequeue checks <code>out</code>; if it is empty, pop everything from <code>in</code> and push it onto <code>out</code>, which reverses the order so the oldest element is now on top, then pop <code>out</code>.</p>
            <p>Trace. Enqueue 1, 2, 3 → <code>in = [1, 2, 3]</code>. Dequeue: <code>out</code> is empty, so move 3, 2, 1 → <code>out = [3, 2, 1]</code>, then pop → 1. Enqueue 4 → <code>in = [4]</code>. Dequeue: <code>out = [3, 2]</code>, pop → 2. Dequeue → 3. Dequeue: <code>out</code> is empty, move 4, pop → 4. The order is exactly FIFO.</p>
            <p>The amortised argument is the useful part. Each element is pushed onto <code>in</code> once, moved to <code>out</code> at most once, and popped from <code>out</code> once. So <code>n</code> enqueues and <code>n</code> dequeues perform at most <code>3n</code> stack operations, which is <code>O(1)</code> amortised. A single dequeue can still be <code>O(n)</code> — precisely when <code>out</code> is empty and <code>in</code> holds <code>n</code> elements. That spike is real, and a latency budget has to account for it even though the average is constant.</p>
            <p><code>front</code> is the same move-if-empty step followed by reading <code>out[out.length - 1]</code>, without popping.</p>
          `,
        },
        {
          kind: "concept",
          title: "Breadth-first search is a queue",
          body: `
            <p>BFS explores a graph in rings. Put the source in the queue. Repeatedly dequeue a node, then enqueue each unvisited neighbour and mark it visited. FIFO order guarantees that every node at distance <code>d</code> is processed before any node at distance <code>d + 1</code>, so the first time a node is reached, it is reached by a shortest path — provided every edge has the same weight.</p>
            <p>Trace a 3 × 3 open grid from the top-left corner. Queue <code>[(0,0)]</code>. Dequeue <code>(0,0)</code>, enqueue <code>(0,1)</code> and <code>(1,0)</code>. Dequeue <code>(0,1)</code>, enqueue <code>(0,2)</code> and <code>(1,1)</code>. Dequeue <code>(1,0)</code>, enqueue <code>(2,0)</code>; <code>(1,1)</code> is already marked. The frontier at distance 2 is <code>[(0,2), (1,1), (2,0)]</code>, and it is one anti-diagonal of the grid. The number of cells at each distance is 1, 2, 3, 2, 1.</p>
            <p>Mark on enqueue, not on dequeue. If a node is marked only when it is removed, several neighbours can enqueue it before its first dequeue, so the queue holds duplicates and the frontier multiplies. The traversal is still correct in the unweighted case, but its memory can be far larger than the graph — the classic cause of a BFS that is right and still dies.</p>
          `,
        },
        {
          kind: "concept",
          title: "What it costs, and where it breaks",
          body: `
            <p>A ring buffer gives <code>O(1)</code> enqueue and dequeue and <code>O(capacity)</code> space, with no allocation after construction. A linked-list queue gives <code>O(1)</code> operations and <code>O(n)</code> space plus per-node overhead. The two-stack queue gives <code>O(1)</code> amortised, <code>O(n)</code> space, and an <code>O(n)</code> worst-case single dequeue.</p>
            <p>BFS costs <code>O(V + E)</code> time and <code>O(V)</code> space for the visited set, plus the frontier. On an open grid the frontier is one anti-diagonal — <code>O(rows + cols)</code> — but on a general graph it can hold most of the vertices, so the queue, not the visited set, is often the memory limit.</p>
            <p>Failure modes: using <code>shift()</code> in a hot loop; a ring buffer with no size counter that cannot distinguish full from empty; overwriting the oldest request when full without deciding that this is the policy; a two-stack queue on a latency-critical path where the occasional <code>O(n)</code> dequeue is unacceptable; and dequeuing an empty queue and treating the returned <code>undefined</code> as a real value.</p>
            <p>For a sliding-window maximum, neither a plain queue nor a stack is enough — you need a deque that can pop from both ends. That structure appears again in the monotonic-stack lesson.</p>
          `,
        },
        {
          kind: "code",
          title: "Queue with two stacks",
          language: "javascript",
          starter: `class Queue {
  constructor() {
    this.in = [];
    this.out = [];
  }
  enqueue(x) { this.in.push(x); }
  dequeue() { return null; }
  front() { return null; }
}

const q = new Queue();
q.enqueue(1); q.enqueue(2);
console.log(q.dequeue());`,
          solution: `class Queue {
  constructor() {
    this.in = [];
    this.out = [];
  }
  enqueue(x) {
    this.in.push(x);
  }
  dequeue() {
    if (this.out.length === 0) {
      while (this.in.length) this.out.push(this.in.pop());
    }
    return this.out.pop();
  }
  front() {
    if (this.out.length === 0) {
      while (this.in.length) this.out.push(this.in.pop());
    }
    return this.out[this.out.length - 1];
  }
}

const q = new Queue();
q.enqueue(1); q.enqueue(2);
console.log(q.dequeue()); // 1`,
          tests: [
            {
              input:
                "const q = new Queue(); q.enqueue(1); q.enqueue(2); q.dequeue()",
              expected: "1",
            },
            {
              input:
                "const q = new Queue(); q.enqueue(1); q.enqueue(2); q.dequeue(); q.dequeue()",
              expected: "2",
            },
            {
              input:
                "const q = new Queue(); q.enqueue(1); q.enqueue(2); q.dequeue(); q.enqueue(3); q.dequeue(); q.dequeue()",
              expected: "3",
            },
            {
              input:
                "const q = new Queue(); q.enqueue(1); q.enqueue(2); q.front()",
              expected: "1",
            },
            {
              input:
                "const q = new Queue(); q.enqueue(1); q.enqueue(2); q.front(); q.dequeue(); q.front()",
              expected: "2",
            },
            {
              input: "const q = new Queue(); q.dequeue()",
              expected: "undefined",
            },
          ],
        },
        {
          kind: "your_turn",
          prompt:
            "Explain why the two-stack queue is amortised O(1) but a single dequeue can be O(n). Then explain what goes wrong in BFS if nodes are marked visited when dequeued rather than when enqueued.",
        },
        {
          kind: "recap",
          points: [
            "A queue is FIFO: enqueue at the back, dequeue at the front; `shift()` makes dequeue O(n) by moving every element.",
            "A ring buffer wraps indices modulo capacity and needs a size counter (or one empty slot) to tell full from empty.",
            "Two stacks give a queue with O(1) amortised operations; each element moves to `out` at most once.",
            "BFS is a queue over the frontier; mark on enqueue, and remember the frontier can be the memory limit.",
          ],
        },
      ],
      sources: [
        {
          label: "Open Data Structures, ch. 2 — Array-Based Lists",
          url: "https://opendatastructures.org/ods-java/2_Array_Based_Lists.html",
        },
        {
          label: "Princeton Algorithms, 1.3 — Stacks and Queues",
          url: "https://algs4.cs.princeton.edu/13stacks/",
        },
      ],
      attribution:
        "Synthesis of Open Data Structures ch. 2 (Morin) on array-based queues and Princeton's 1.3 material on the queue ADT, including the two-stack implementation.",
    },
    {
      slug: "monotonic-stack",
      title: "Monotonic stack",
      sections: [
        {
          kind: "scenario",
          title: "The problem",
          body: `
            <p>A weather service stores 250,000 daily temperatures and wants, for each day, the number of days until a warmer one. The brute-force answer scans forward from every day until it finds a higher temperature. On a mostly cooling year that is about <code>n²/2</code> comparisons — roughly 31 billion for 250,000 days. The data is read once, but the query is answered <code>n</code> times.</p>
            <p>A monotonic stack answers all of them in one left-to-right pass, with 250,000 pushes and at most 250,000 pops. The insight is that a day's answer is decided the moment a warmer day arrives, and until then that day is simply waiting. The stack holds exactly the days that are still waiting.</p>
          `,
        },
        {
          kind: "concept",
          title: "The invariant: a decreasing stack of unresolved indices",
          body: `
            <p>Keep a stack of <em>indices</em> whose answer is not yet known, with temperatures strictly decreasing from bottom to top. For each index <code>i</code>, while the stack is non-empty and <code>temps[stack.top] &lt; temps[i]</code>, pop <code>j</code> and set <code>answer[j] = i − j</code>. Then push <code>i</code>. Any index still on the stack when the scan ends has no warmer day to its right, so its answer stays 0.</p>
            <p>The stack stays decreasing because every index with a smaller temperature is popped before <code>i</code> is pushed. Whatever remains on top is therefore at least <code>temps[i]</code>. The stack is not sorted by value; it is a list of unresolved days in the order they arrived, and that order happens to be decreasing.</p>
            <p>Trace <code>[73, 74, 75, 71, 69, 72, 76, 73]</code>:</p>
            <ul>
              <li><code>i = 0</code>, 73: push 0. Stack <code>[0]</code>.</li>
              <li><code>i = 1</code>, 74: 73 &lt; 74, pop 0, answer 0 = 1. Push 1. Stack <code>[1]</code>.</li>
              <li><code>i = 2</code>, 75: 74 &lt; 75, pop 1, answer 1 = 1. Push 2. Stack <code>[2]</code>.</li>
              <li><code>i = 3</code>, 71: 75 &gt; 71, push 3. Stack <code>[2, 3]</code>.</li>
              <li><code>i = 4</code>, 69: push 4. Stack <code>[2, 3, 4]</code>.</li>
              <li><code>i = 5</code>, 72: pop 4 (69), answer 4 = 1; pop 3 (71), answer 3 = 2; 75 &gt; 72, stop. Push 5. Stack <code>[2, 5]</code>.</li>
              <li><code>i = 6</code>, 76: pop 5 (72), answer 5 = 1; pop 2 (75), answer 2 = 4. Push 6. Stack <code>[6]</code>.</li>
              <li><code>i = 7</code>, 73: push 7. Stack <code>[6, 7]</code>.</li>
            </ul>
            <p>Answers: <code>[1, 1, 4, 2, 1, 1, 0, 0]</code>. Days 6 and 7 never see a warmer day, which is why they remain on the stack.</p>
            <p>Store the index, not the value. The answer is a distance, so you need to know where the waiting day was. And the comparison is strict: an equal temperature is not warmer, so <code>&lt;</code> leaves the earlier day waiting rather than resolving it.</p>
          `,
        },
        {
          kind: "concept",
          title: "Why the total is O(n)",
          body: `
            <p>The inner <code>while</code> looks unbounded, but count what it does across the whole scan rather than per iteration. Each index is pushed exactly once. An index can be popped at most once, because a popped index is never pushed again. Therefore the total number of pops is at most <code>n</code>, and the total work is <code>n</code> pushes plus at most <code>n</code> pops plus <code>n</code> loop iterations — <code>O(n)</code>.</p>
            <p>Two extremes show the bound is real. A strictly decreasing input <code>[5, 4, 3, 2, 1]</code> never pops during the scan: <code>n</code> pushes, and the stack ends at height <code>n</code>, so time is <code>O(n)</code> and space is <code>O(n)</code>. A strictly increasing input <code>[1, 2, 3, 4, 5]</code> pops the previous top on every step: one pop per index, and the stack never exceeds height 1, so time is <code>O(n)</code> and space is <code>O(1)</code>.</p>
            <p>This is the same accounting as the two-stack queue: an element that is pushed once and popped once contributes a constant total, no matter how long it waits. The stack's height is the number of unresolved days, and that can be <code>n</code>, so the worst-case space is <code>O(n)</code> even though the common case is small.</p>
          `,
        },
        {
          kind: "concept",
          title: "The same stack finds rectangle widths",
          body: `
            <p>The largest rectangle in a histogram <code>[2, 1, 5, 6, 2, 3]</code> is the other canonical use. For each bar, the largest rectangle that uses its height extends left and right until a shorter bar. A monotonic <em>increasing</em> stack of indices finds both boundaries in one pass. When a bar shorter than the top arrives at <code>i</code>, the top's right boundary is <code>i</code>, and its left boundary is the index now below it on the stack. The area is <code>height[top] × (i − stack.top − 1)</code>.</p>
            <p>Append a sentinel bar of height 0 so every remaining bar is flushed at the end. Trace:</p>
            <ul>
              <li><code>i = 0</code>, h 2: push 0. Stack <code>[0]</code>.</li>
              <li><code>i = 1</code>, h 1: pop 0, width <code>1 − (−1) − 1 = 1</code>, area 2. Push 1.</li>
              <li><code>i = 2</code>, h 5: push 2. <code>i = 3</code>, h 6: push 3.</li>
              <li><code>i = 4</code>, h 2: pop 3 (6), width 1, area 6; pop 2 (5), width <code>4 − 1 − 1 = 2</code>, area 10. Push 4.</li>
              <li><code>i = 5</code>, h 3: push 5.</li>
              <li><code>i = 6</code>, sentinel 0: pop 5 (3), width 1, area 3; pop 4 (2), width 4, area 8; pop 1 (1), width 6, area 6.</li>
            </ul>
            <p>The maximum is 10, from the two bars of height 5 and 6. The width formula is the part people get wrong: the bar below the popped one is the nearest shorter bar on the left, so the rectangle spans the open interval between them, which is <code>i − below − 1</code> elements.</p>
          `,
        },
        {
          kind: "concept",
          title: "Where it breaks",
          body: `
            <p>Equal values are the first trap. With <code>&lt;</code>, a duplicate stays on the stack and is resolved by a later strictly greater value; with <code>&lt;=</code>, the earlier duplicate is popped by the later one. Both can be correct for "next greater", but for histogram widths the choice decides which duplicate owns the full width. Pick one, write the trace, and keep it consistent.</p>
            <p>Missing the sentinel is the second: without the final 0, bars still on the stack never receive an area, and the answer is silently too small. Direction is the third: next-smaller uses <code>&gt;</code> and an increasing stack, and mixing the two produces wrong answers only on some inputs — the kind of bug that passes the first three test cases.</p>
            <p>A sliding-window maximum needs a deque, not a stack. Pop from the back while the incoming value is larger, and pop from the front when the front index leaves the window. A stack can only remove from one end, so it cannot expire the oldest element; using one there gives the maximum of the whole prefix, not of the window.</p>
            <p>The pattern applies whenever each element's answer is decided by the first element that breaks a monotonic order: next greater, next smaller, stock spans, histogram areas, and temperatures. Recognising that sentence is most of the interview.</p>
          `,
        },
        {
          kind: "visual",
          title: "Next greater element with a monotonic stack",
          frames: [
            {
              id: "f1",
              kind: "stack",
              caption:
                "Push day 0 (73). The stack holds unresolved days, strictly decreasing from bottom to top.",
              state: {
                kind: "stack",
                values: [73],
                highlight: 0,
              },
            },
            {
              id: "f2",
              kind: "stack",
              caption:
                "Day 1 is 74 > 73, so pop 73 and answer day 0 with 1. Push 74. Stack [74].",
              state: {
                kind: "stack",
                values: [74],
                highlight: 0,
              },
            },
          ],
        },
        {
          kind: "code",
          title: "Next greater element, and days until warmer",
          language: "javascript",
          starter: `function nextGreater(arr) {
  const res = new Array(arr.length).fill(-1);
  const stack = [];
  for (let i = 0; i < arr.length; i++) {
    // TODO: pop while the top is smaller, then push i.
  }
  return res;
}

function dailyTemperatures(temps) {
  const res = new Array(temps.length).fill(0);
  const stack = [];
  // TODO: same walk, but store the distance i - j.
  return res;
}

console.log(nextGreater([4, 5, 2, 10]));`,
          solution: `function nextGreater(arr) {
  const res = new Array(arr.length).fill(-1);
  const stack = [];
  for (let i = 0; i < arr.length; i++) {
    while (stack.length && arr[stack[stack.length - 1]] < arr[i]) {
      res[stack.pop()] = arr[i];
    }
    stack.push(i);
  }
  return res;
}

function dailyTemperatures(temps) {
  const res = new Array(temps.length).fill(0);
  const stack = [];
  for (let i = 0; i < temps.length; i++) {
    while (stack.length && temps[stack[stack.length - 1]] < temps[i]) {
      const j = stack.pop();
      res[j] = i - j;
    }
    stack.push(i);
  }
  return res;
}

console.log(nextGreater([4, 5, 2, 10])); // [5, 10, 10, -1]`,
          tests: [
            { input: "nextGreater([])", expected: "[]" },
            { input: "nextGreater([1])", expected: "[-1]" },
            { input: "nextGreater([4,5,2,10])", expected: "[5,10,10,-1]" },
            { input: "nextGreater([2,2,3])", expected: "[3,3,-1]" },
            { input: "nextGreater([5,4,3])", expected: "[-1,-1,-1]" },
            {
              input: "dailyTemperatures([73,74,75,71,69,72,76,73])",
              expected: "[1,1,4,2,1,1,0,0]",
            },
            {
              input: "dailyTemperatures([30,40,50,60])",
              expected: "[1,1,1,0]",
            },
            { input: "dailyTemperatures([30,60,90])", expected: "[1,1,0]" },
          ],
        },
        {
          kind: "your_turn",
          prompt:
            "The inner `while` can pop many indices in one step. Give the accounting argument that makes the whole scan O(n), and say which input makes the stack grow to height n.",
        },
        {
          kind: "recap",
          points: [
            "A monotonic stack holds unresolved indices in monotonic order; a new value resolves every smaller one it can.",
            "Each index is pushed once and popped at most once, so the total is O(n) despite the nested loop.",
            "Store indices, not values, when the answer is a distance; use a sentinel to flush the stack.",
            "Histogram widths come from the index below the popped bar; equal values and a missing sentinel are the classic bugs.",
          ],
        },
      ],
      sources: [
        {
          label: "CP-Algorithms — Stack and Queue Modification",
          url: "https://cp-algorithms.com/data_structures/stack_queue_modification.html",
        },
        {
          label: "GeeksforGeeks — Introduction to Monotonic Stack",
          url: "https://www.geeksforgeeks.org/introduction-to-monotonic-stack-2/",
        },
      ],
      attribution:
        "Synthesis of CP-Algorithms' notes on stack and queue modification and GeeksforGeeks' monotonic-stack walkthrough, with the temperature and histogram traces worked here.",
    },
    {
      slug: "lru-cache",
      title: "LRU cache",
      sections: [
        {
          kind: "scenario",
          title: "The problem",
          body: `
            <p>An API gateway caches 10,000 user profiles in front of a database that charges per read. At 40,000 requests per second, a cache hit saves a round trip; a miss costs one. The cache cannot grow without bound, so when it is full something must be evicted — and the useful choice is the entry that has not been touched for the longest time, because a profile read once this morning is less likely to be read again than one read a second ago.</p>
            <p>That policy is least-recently-used. The requirement is not just correctness but <code>O(1)</code> per <code>get</code> and <code>put</code>: at 40,000 requests per second, an <code>O(n)</code> scan of 10,000 entries is 400 million comparisons per second, which is the database cost again in CPU. An array plus <code>splice</code> does not meet it; removing an element in the middle shifts everything after it.</p>
          `,
        },
        {
          kind: "concept",
          title: "Two structures, one invariant",
          body: `
            <p>The cache needs two different lookups. By key, to find the value in <code>O(1)</code> — that is a hash map. By recency, to know which entry is oldest and to move an entry to the front — that is a doubly linked list. Neither structure alone is enough: a hash map has no order, and a list has no key lookup.</p>
            <p>Combine them. The map stores <code>key → node</code>, not <code>key → value</code>. The list stores nodes in recency order, most recent at the head, least recent at the tail. The map's value is a reference to the same node that sits in the list, so a lookup yields a node that can be unlinked and relinked in <code>O(1)</code> — no search for the predecessor, because the node carries its own <code>prev</code> and <code>next</code>.</p>
            <p>The invariant is: every key in the map has exactly one node in the list, every node in the list has exactly one key in the map, and the list order is recency order. Every operation must preserve all three parts.</p>
            <p>Two sentinel nodes, <code>head</code> and <code>tail</code>, remove the boundary cases. A real node always has a predecessor and a successor, so insert-at-front and remove-at-back are the same two pointer writes as any other position. Without sentinels, every operation needs a branch for "the list is empty" or "the node is the head".</p>
          `,
        },
        {
          kind: "concept",
          title: "A trace at capacity 2",
          body: `
            <p>Start empty, capacity 2. <code>put(1, 1)</code> → list <code>[1]</code>. <code>put(2, 2)</code> → list <code>[2, 1]</code>, with 2 most recent. <code>get(1)</code> → returns 1, and because a read counts as use, node 1 moves to the front: <code>[1, 2]</code>.</p>
            <p><code>put(3, 3)</code> → the cache is full, so evict the tail, which is 2. Insert 3 at the front: <code>[3, 1]</code>. <code>get(2)</code> → <code>-1</code>, because 2 is gone. <code>put(4, 4)</code> → evict the tail, which is 1: <code>[4, 3]</code>. <code>get(1)</code> → <code>-1</code>, <code>get(3)</code> → 3, <code>get(4)</code> → 4.</p>
            <p>Two details decide this trace. First, <code>get</code> refreshes recency; a cache that only refreshes on <code>put</code> is not LRU, it is "least recently written", which is a different and usually worse policy. Second, <code>put</code> on an existing key must also refresh: overwrite the value and move the node to the front. Updating a key without moving it leaves a recently written entry sitting at the eviction end.</p>
            <p>Capacity 1 is the edge case that catches both: <code>put(1, 1)</code>, then <code>put(2, 2)</code> evicts 1 immediately, so <code>get(1)</code> is <code>-1</code> and <code>get(2)</code> is 2. A capacity of 0 must evict on every put and store nothing.</p>
          `,
        },
        {
          kind: "concept",
          title: "Why it is O(1), and the JavaScript Map shortcut",
          body: `
            <p><code>get</code> does one map lookup, then four pointer writes to unlink the node and relink it at the front: <code>O(1)</code> expected, because the hash map is <code>O(1)</code> expected. <code>put</code> does one lookup, one insert at the front, and — only when over capacity — one removal at the tail plus one map delete: also <code>O(1)</code>. Space is <code>O(capacity)</code> for the nodes plus the map's buckets.</p>
            <p>JavaScript's <code>Map</code> preserves insertion order, and iterating it yields keys in that order. That makes a shorter implementation possible: store <code>key → value</code> directly, and treat the first key as the least recently used. <code>get</code> reads the value, deletes the key and re-inserts it, which moves it to the end. <code>put</code> does the same, then deletes the first key if the size exceeds capacity.</p>
            <p>The subtlety is that <code>set</code> on an existing key does <em>not</em> move it to the end — the specification says updating a value leaves the insertion position unchanged. The delete-then-set is not stylistic; without it, a refreshed entry stays at the eviction end and the cache quietly becomes FIFO. That is the single most common bug in Map-based solutions.</p>
            <p>The <code>Map</code> version has the same asymptotics and a smaller constant, which is why it is a fine answer in JavaScript. The two-structure version is what the question is testing when it says "design a cache": it demonstrates that you know why the map alone cannot answer "which entry is oldest".</p>
          `,
        },
        {
          kind: "concept",
          title: "What it costs, and where it breaks",
          body: `
            <p>LRU is <code>O(1)</code> per operation and <code>O(capacity)</code> space. Its weakness is scan resistance. A sequential scan over more distinct keys than the cache holds touches each key once, evicts everything, and produces a 0% hit rate — even though the scan has perfect temporal locality in the sense of "just used". Every eviction is a miss for the next request. This is why production caches often use segmented LRU, where new entries start in a probationary segment and must be re-accessed before they can evict established entries.</p>
            <p>LRU also ignores frequency: a key read 10,000 times an hour ago is evicted before a key read once a second ago. LFU (least frequently used) keeps a count, but a formerly hot key can pin memory forever unless the count decays. FIFO is simpler and worse for the same reason. The right policy depends on the access distribution, not on a universal winner.</p>
            <p>Other failure modes: forgetting to refresh on <code>get</code>; forgetting to refresh on an existing-key <code>put</code>; evicting before inserting when capacity is 1, which drops the entry that was just written; and sharing one cache object across concurrent requests without a lock, where two evictions can race and leave the list and the map disagreeing.</p>
            <p>In an interview, state the invariant first, then the two structures, then the four pointer operations, then the edge cases. The code is short; the reasoning is what is being graded.</p>
          `,
        },
        {
          kind: "visual",
          title: "LRU cache: recency list in one pass",
          frames: [
            {
              id: "f1",
              kind: "stack",
              caption:
                "put(1,1) -> recency list [1]. The stack holds keys in recency order, most recent at the front.",
              state: {
                kind: "stack",
                values: [1],
                highlight: 0,
              },
            },
            {
              id: "f2",
              kind: "stack",
              caption:
                "put(2,2) -> list [2,1], 2 most recent; get(1) refreshes node 1 to the front -> [1,2].",
              state: {
                kind: "stack",
                values: [2, 1],
                highlight: 0,
              },
            },
          ],
        },
        {
          kind: "code",
          title: "LRU cache (Map-based, O(1))",
          language: "javascript",
          starter: `class LRUCache {
  constructor(capacity) {
    this.cap = capacity;
    this.map = new Map();
  }
  get(key) {
    // TODO: return -1 on miss; refresh recency on hit.
    return -1;
  }
  put(key, value) {
    // TODO: refresh if present, insert, evict the oldest if over capacity.
  }
}

const c = new LRUCache(2);
c.put(1, 1); c.put(2, 2);
console.log(c.get(1));`,
          solution: `class LRUCache {
  constructor(capacity) {
    this.cap = capacity;
    this.map = new Map();
  }
  get(key) {
    if (!this.map.has(key)) return -1;
    const value = this.map.get(key);
    this.map.delete(key);
    this.map.set(key, value);
    return value;
  }
  put(key, value) {
    if (this.map.has(key)) this.map.delete(key);
    this.map.set(key, value);
    if (this.map.size > this.cap) {
      const oldest = this.map.keys().next().value;
      this.map.delete(oldest);
    }
  }
}

const c = new LRUCache(2);
c.put(1, 1); c.put(2, 2);
console.log(c.get(1)); // 1`,
          tests: [
            {
              input:
                "const c = new LRUCache(1); c.put(1, 1); c.put(2, 2); c.get(1)",
              expected: "-1",
            },
            {
              input:
                "const c = new LRUCache(2); c.put(1, 1); c.put(2, 2); c.get(1); c.put(3, 3); c.get(2)",
              expected: "-1",
            },
            {
              input:
                "const c = new LRUCache(2); c.put(1, 1); c.put(2, 2); c.get(1); c.put(3, 3); c.get(3)",
              expected: "3",
            },
            {
              input:
                "const c = new LRUCache(2); c.put(1, 1); c.put(2, 2); c.get(1); c.put(3, 3); c.get(1)",
              expected: "1",
            },
            {
              input:
                "const c = new LRUCache(2); c.put(1, 1); c.put(2, 2); c.put(1, 10); c.put(3, 3); c.get(2)",
              expected: "-1",
            },
            {
              input:
                "const c = new LRUCache(2); c.put(1, 1); c.put(1, 10); c.get(1)",
              expected: "10",
            },
            {
              input: "const c = new LRUCache(0); c.put(1, 1); c.get(1)",
              expected: "-1",
            },
          ],
        },
        {
          kind: "your_turn",
          prompt:
            "`map.set` on an existing key does not move it to the end. Explain what a `get` implementation that skips the delete-then-set actually implements, and why the capacity-1 case exposes it immediately.",
        },
        {
          kind: "recap",
          points: [
            "LRU needs a hash map for key lookup and a doubly linked list for recency; neither alone can answer both questions.",
            "The map stores key → node so a hit can unlink and relink in O(1); sentinels remove the boundary branches.",
            "Both `get` and an existing-key `put` must refresh recency, or the cache becomes least-recently-written or FIFO.",
            "LRU has no scan resistance: a sequential scan larger than the cache evicts everything and hits 0%.",
          ],
        },
      ],
      sources: [
        {
          label: "GeeksforGeeks — LRU Cache Implementation",
          url: "https://www.geeksforgeeks.org/lru-cache-implementation/",
        },
        {
          label: "Wikipedia — Cache replacement policies",
          url: "https://en.wikipedia.org/wiki/Cache_replacement_policies",
        },
      ],
      attribution:
        "Synthesis of GeeksforGeeks' LRU implementation notes and Wikipedia's survey of cache replacement policies, including LRU's scan-resistance weakness.",
    },
  ],
  interviewByte: {
    shape: "Design an LRU cache.",
    strongAnswer:
      "Hash map from key to node plus a doubly linked list in recency order; get and put are O(1) expected, with sentinels and a refresh on every access.",
    trap: "Using an array and shifting (O(n) per op), or refreshing recency on put but not on get.",
  },
  recap: [
    "Stack LIFO, queue FIFO — both O(1) at the correct end; shift() is the O(n) mistake.",
    "A monotonic stack resolves each element once, so a nested while is still O(n) total.",
    "An LRU cache is a hash map plus a doubly linked list; O(1) get and put, with recency refreshed on every access.",
    "Every structure here trades a constraint for a guarantee: one end, one order, one eviction policy.",
  ],
  attribution:
    "Synthesis of Open Data Structures ch. 2, Princeton 1.3, CP-Algorithms, GeeksforGeeks and Wikipedia's cache-policy survey.",
};
