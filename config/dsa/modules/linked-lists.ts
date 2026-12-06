import type { DsaModule } from "../types";

export const linkedListsModule: DsaModule = {
  slug: "linked-lists",
  order: 8,
  part: 1,
  partTitle: "Core data structures",
  title: "Linked Lists",
  description:
    "Singly, doubly, circular lists; reverse; cycle detection; merge.",
  kind: "lesson+task",
  story:
    "When you need O(1) insert/delete at the front and don't need random access, a linked list beats an array.",
  chapters: [
    { slug: "basics", title: "Basics", lessonSlug: "basics" },
    { slug: "operations", title: "Operations", lessonSlug: "operations" },
    {
      slug: "cycle-detection",
      title: "Cycle detection",
      lessonSlug: "cycle-detection",
    },
    { slug: "merge", title: "Merge lists", lessonSlug: "merge-lists" },
  ],
  lessons: [
    {
      slug: "basics",
      title: "Linked list basics",
      sections: [
        {
          kind: "scenario",
          title: "The problem",
          body: `
            <p>An editor keeps a list of 100,000 recent operations for undo. Undo needs the most recent operation, and inserting a new one at the front is the common case. With an array, <code>unshift</code> moves every element — 100,000 pointer copies per keystroke, 800 KB of memmove. With a linked list, the same insert rewires one pointer.</p>
            <p>The price appears when the editor must jump to operation 50,000 to render a diff: the array reads it with one multiply-add, the linked list walks 50,000 nodes. Neither structure is better; they optimise different operations.</p>
          `,
        },
        {
          kind: "concept",
          title: "A node, a head, and null",
          body: `
            <p>A linked list is a chain of nodes. Each node holds a value and a reference to the next node; the last node's reference is <code>null</code>. The list itself is just a reference to the first node, called the head. There is no index and no contiguous block: node 3's address is whatever the allocator returned, and the only way to reach it is to follow two references.</p>
            <p>Trace the list <code>1 → 2 → 3 → null</code>. <code>head.val</code> is 1, <code>head.next.val</code> is 2, <code>head.next.next.val</code> is 3, and <code>head.next.next.next</code> is null. Asking for the <code>k</code>-th element costs <code>k</code> reference hops, so access is <code>O(k)</code>, or <code>O(n)</code> in the worst case.</p>
            <p>The empty list is <code>head === null</code>. That single representation is why every list algorithm starts with a null check: there is no sentinel object unless you create one.</p>
          `,
        },
        {
          kind: "concept",
          title: "The trade against arrays",
          body: `
            <p>An array stores elements contiguously, so the address of index <code>i</code> is <code>base + i × size</code> — one multiply and one add, <code>O(1)</code>. A linked list has no formula; it must follow pointers. That is the first trade: random access versus cheap splicing.</p>
            <p>The second trade is insertion. Inserting at the front of an array shifts every element, <code>O(n)</code>; inserting after a known node in a list rewires two pointers, <code>O(1)</code>. But "known node" is doing a lot of work. If you must search for the position first, the total is <code>O(n)</code>, and the list has gained nothing.</p>
            <p>The third trade is locality. An array scan reads consecutive cache lines, so the hardware prefetcher hides most of the memory latency. A list scan chases pointers to unrelated addresses, and each hop can be a cache miss. This is why a linked list is often several times slower than an array even when both are <code>O(n)</code>: the asymptotic notation counts operations, not stalls.</p>
            <p>Memory is the fourth. An array of <code>n</code> 64-bit values is <code>8n</code> bytes. A list node needs the value plus a next reference plus object headers, so the per-element cost is tens of bytes, and every node is a separate allocation.</p>
          `,
        },
        {
          kind: "concept",
          title: "Singly, doubly, circular, sentinel",
          body: `
            <p>A singly linked list has one pointer per node. A doubly linked list adds <code>prev</code>, which costs another reference per node but makes deletion <code>O(1)</code> given only the node — no search for the predecessor — and allows backward traversal.</p>
            <p>A circular list points the last node back at the head instead of null. That is useful for round-robin scheduling: advance the pointer and you are at the next worker, forever. The cost is that "end" is no longer a null check; you must stop when you return to the start.</p>
            <p>A sentinel (or dummy) node is a node that holds no data and sits before the head. It removes the "insert at head" and "delete the head" special cases, because the head always has a predecessor. The merge lesson uses one.</p>
            <p>In JavaScript, a node is an object literal <code>{ val, next }</code> or a class instance. There is no struct packing, so a list of a million numbers is a million objects — which is exactly the memory and locality cost above.</p>
            <p>One consequence is easy to miss: lists alias. Two heads can share a tail, and mutating a shared node is visible through both. Arrays copy on assignment; lists do not. That is a feature for persistent structures and a source of spooky action at a distance when a helper function "just reverses" a list another part of the program still holds.</p>
          `,
        },
        {
          kind: "concept",
          title: "What it costs, and when to use one",
          body: `
            <p>Traversal is <code>O(n)</code> time and <code>O(1)</code> space. Insert or delete after a known node is <code>O(1)</code>. Search is <code>O(n)</code>. Reversal is <code>O(n)</code> time and <code>O(1)</code> space. A doubly linked list adds <code>O(1)</code> delete-given-node and <code>O(1)</code> append with a tail pointer.</p>
            <p>Use a linked list when the workload is splice-heavy at known positions: an LRU cache's recency list, a free-list allocator, an undo chain, or the buckets of a hash table with chaining. Use an array when the workload is index-heavy, iteration-heavy, or memory-sensitive — which is most of the time.</p>
            <p>The honest summary: the list's <code>O(1)</code> insert is real, but only after you have paid <code>O(n)</code> to find the place. Its advantage is that the splice itself does not move the other elements, which matters when the elements are large or their addresses are observed.</p>
          `,
        },
        {
          kind: "visual",
          title: "A node, a head, and the hop count",
          frames: [
            {
              id: "f1",
              kind: "linkedlist",
              caption:
                "Trace 1 -> 2 -> 3 -> null: head.val = 1, head.next.next.val = 3, and the last node's next is null. Asking for the 3rd node costs two hops, O(k).",
              state: {
                kind: "linkedlist",
                nodes: [
                  { value: 1, next: "2" },
                  { value: 2, next: "3" },
                  { value: 3 },
                ],
                head: "1",
              },
            },
            {
              id: "f2",
              kind: "linkedlist",
              caption:
                "Insert at the head: create a node whose next is the old head, then point the head at it — one write, O(1). An array unshift shifts all n elements, O(n).",
              state: {
                kind: "linkedlist",
                nodes: [
                  { value: 0, next: "1" },
                  { value: 1, next: "2" },
                  { value: 2, next: "3" },
                  { value: 3 },
                ],
                head: "0",
              },
            },
          ],
        },
        {
          kind: "code",
          title: "Length and traversal",
          language: "javascript",
          starter: `class ListNode {
  constructor(val, next = null) {
    this.val = val;
    this.next = next;
  }
}

function build(vals) {
  let head = null;
  for (let i = vals.length - 1; i >= 0; i--) {
    head = new ListNode(vals[i], head);
  }
  return head;
}

function length(head) {
  // TODO: walk the list and count nodes.
  return 0;
}

function toArray(head) {
  // TODO: collect the values into an array.
  return [];
}

console.log(toArray(build([1, 2, 3])));`,
          solution: `class ListNode {
  constructor(val, next = null) {
    this.val = val;
    this.next = next;
  }
}

function build(vals) {
  let head = null;
  for (let i = vals.length - 1; i >= 0; i--) {
    head = new ListNode(vals[i], head);
  }
  return head;
}

function length(head) {
  let count = 0;
  for (let node = head; node; node = node.next) count++;
  return count;
}

function toArray(head) {
  const out = [];
  for (let node = head; node; node = node.next) out.push(node.val);
  return out;
}

console.log(toArray(build([1, 2, 3])));`,
          tests: [
            { input: "length(null)", expected: "0" },
            { input: "length(build([1,2,3]))", expected: "3" },
            { input: "toArray(build([]))", expected: "[]" },
            { input: "toArray(build([1,2,3]))", expected: "[1,2,3]" },
            { input: "build([1,2,3]).next.next.val", expected: "3" },
          ],
        },
        {
          kind: "your_turn",
          prompt:
            "A colleague says a linked list is faster than an array for insertion. Name the operation where that is true, the operation where it is false, and the hardware reason a list traversal can lose to an array scan even though both are O(n).",
        },
        {
          kind: "recap",
          points: [
            "A list is nodes of value + next, reached through a head; access is O(n), not O(1).",
            "Insert/delete after a known node is O(1), but finding the node is O(n).",
            "Arrays win on random access, locality and memory; lists win on splicing without moving elements.",
            "Doubly linked lists add prev for O(1) delete-given-node; sentinels remove head and tail special cases.",
          ],
        },
      ],
      sources: [
        {
          label: "Open Data Structures, ch. 3 — Linked Lists",
          url: "https://opendatastructures.org/ods-java/3_Linked_Lists.html",
        },
        {
          label: "VisuAlgo — Linked List",
          url: "https://visualgo.net/en/list",
        },
      ],
      attribution:
        "Synthesis of Open Data Structures ch. 3 (Morin) on singly and doubly linked lists, and VisuAlgo's linked-list visualisation.",
    },
    {
      slug: "operations",
      title: "Reverse, insert, delete",
      sections: [
        {
          kind: "scenario",
          title: "The problem",
          body: `
            <p>An undo history is a linked list of actions. Pressing undo must walk it backwards, but the list only points forward. Reversing it in place turns the chain around so the most recent action is at the head — and it must not allocate a second list, because the history can be large.</p>
            <p>The same three-pointer walk reverses a sublist, rotates a list, and is the first half of "reverse nodes in k-groups". It is the canonical pointer-rewiring exercise, and the place where the "save the next pointer" rule is learned.</p>
          `,
        },
        {
          kind: "concept",
          title: "Reverse: three pointers, one invariant",
          body: `
            <p>Keep three references: <code>prev</code> (the already-reversed prefix), <code>curr</code> (the first node of the unreversed suffix), and <code>next</code> (the node after <code>curr</code>, saved before rewiring). The invariant is: everything before <code>curr</code> is reversed and ends at <code>prev</code>; everything from <code>curr</code> onward is untouched.</p>
            <p>Trace <code>1 → 2 → 3 → null</code>. Start <code>prev = null</code>, <code>curr = 1</code>.</p>
            <ul>
              <li>Step 1: <code>next = 2</code>; <code>1.next = null</code>; <code>prev = 1</code>; <code>curr = 2</code>.</li>
              <li>Step 2: <code>next = 3</code>; <code>2.next = 1</code>; <code>prev = 2</code>; <code>curr = 3</code>.</li>
              <li>Step 3: <code>next = null</code>; <code>3.next = 2</code>; <code>prev = 3</code>; <code>curr = null</code>.</li>
            </ul>
            <p>The loop ends when <code>curr</code> is null, and <code>prev</code> is the new head: <code>3 → 2 → 1 → null</code>.</p>
            <p>The order of the four assignments is not arbitrary. <code>next = curr.next</code> must come first; if you set <code>curr.next = prev</code> before saving next, you overwrite the only reference to the rest of the list and it is lost. That is the classic bug, and it is why the trace writes the four lines in that order.</p>
          `,
        },
        {
          kind: "concept",
          title: "Insert and delete",
          body: `
            <p>Insert after a node: create the new node with <code>next = node.next</code>, then set <code>node.next = newNode</code>. Two writes, <code>O(1)</code>. The order matters for the same reason: if you set <code>node.next = newNode</code> first, you lose the old successor.</p>
            <p>Delete after a node: <code>node.next = node.next.next</code>. One write, <code>O(1)</code>. To delete the node itself in a singly linked list you need its predecessor, because the predecessor's <code>next</code> is the only pointer that can skip it. A doubly linked list removes that requirement: <code>node.prev.next = node.next; node.next.prev = node.prev</code>.</p>
            <p>At the head there is no predecessor. Either special-case it (<code>head = head.next</code>) or add a sentinel before the head, so every real node has one. The sentinel is the same trick the merge lesson uses with a dummy head.</p>
            <p>Trace insert 2 after 1 in <code>1 → 3</code>: the new node 2 has <code>next = 3</code>; then <code>1.next = 2</code> → <code>1 → 2 → 3</code>. Delete after 1: <code>1.next = 2.next = 3</code> → <code>1 → 3</code>.</p>
          `,
        },
        {
          kind: "concept",
          title: "Why it terminates, and the edge cases",
          body: `
            <p>The reverse loop advances <code>curr</code> to the saved <code>next</code> on every iteration, and the list is finite and acyclic, so <code>curr</code> reaches null. The invariant is preserved by the four assignments: the node at <code>curr</code> moves from the unreversed suffix to the front of the reversed prefix.</p>
            <p>Four inputs break naive code. The empty list: <code>curr</code> is null, the loop never runs, and the function must return <code>prev</code> (null), not <code>head</code>. The single node: its <code>next</code> becomes null, which is correct. Two nodes: the first iteration makes the old head point at null, and the second makes the old tail point at it.</p>
            <p>A cycle makes the loop non-terminating, so reverse assumes an acyclic list. If the input might be cyclic, detect the cycle first — the next lesson does exactly that.</p>
          `,
        },
        {
          kind: "concept",
          title: "What it costs, and the recursive version",
          body: `
            <p>Iterative reverse is <code>O(n)</code> time and <code>O(1)</code> space: three references, no allocation. The recursive version is also <code>O(n)</code> time but <code>O(n)</code> stack space, and it overflows the call stack somewhere around ten thousand frames in typical JavaScript engines. For a list that can be long, iterative is the safe choice.</p>
            <p>Insert and delete are <code>O(1)</code> after the position is known, <code>O(n)</code> if you must search. Reversing a sublist between positions <code>m</code> and <code>n</code> is the same rewiring with a sentinel and a saved tail; it is the LeetCode 92 shape.</p>
            <p>An array can also be reversed in <code>O(n)</code> time and <code>O(1)</code> space by swapping from both ends, so the list version is not asymptotically better. It is the only option when the data is already a chain of nodes and copying it into an array would double the memory.</p>
            <p>Swapping values instead of rewiring pointers also looks like a reversal, and costs the same time and space. It is usually the wrong answer because it changes node identity: an external reference to the node that held 1 now sees 3. The build task in this module rejects that solution for exactly this reason, and the rejection is not pedantry — caches, LRU lists and undo chains all hold node references across the operation.</p>
          `,
        },
        {
          kind: "visual",
          title: "Reverse: save next before rewiring",
          frames: [
            {
              id: "f1",
              kind: "linkedlist",
              caption:
                "Reverse 1 -> 2 -> 3 -> null: prev = null, curr = head = 1. Step: next = 2 (save), 1.next = null, prev = 1, curr = 2.",
              state: {
                kind: "linkedlist",
                nodes: [
                  { value: 1, next: "" },
                  { value: 2, next: "3" },
                  { value: 3 },
                ],
                head: "1",
              },
            },
            {
              id: "f2",
              kind: "linkedlist",
              caption:
                "Reverse: after the third step prev is the new head, giving 3 -> 2 -> 1 -> null. The new head is prev.",
              state: {
                kind: "linkedlist",
                nodes: [
                  { value: 3, next: "2" },
                  { value: 2, next: "1" },
                  { value: 1, next: "" },
                ],
                head: "3",
              },
            },
          ],
        },
        {
          kind: "code",
          title: "Reverse, insert after, remove after",
          language: "javascript",
          starter: `class ListNode {
  constructor(val, next = null) {
    this.val = val;
    this.next = next;
  }
}

function build(vals) {
  let head = null;
  for (let i = vals.length - 1; i >= 0; i--) {
    head = new ListNode(vals[i], head);
  }
  return head;
}

function toArray(head) {
  const out = [];
  for (let node = head; node; node = node.next) out.push(node.val);
  return out;
}

function reverse(head) {
  // TODO: rewire prev/curr/next in one pass.
  return head;
}

function insertAfter(node, val) {
  // TODO: create a node and splice it after the given node.
  return null;
}

function removeAfter(node) {
  // TODO: unlink and return the node after the given node.
  return null;
}

console.log(toArray(reverse(build([1, 2, 3]))));`,
          solution: `class ListNode {
  constructor(val, next = null) {
    this.val = val;
    this.next = next;
  }
}

function build(vals) {
  let head = null;
  for (let i = vals.length - 1; i >= 0; i--) {
    head = new ListNode(vals[i], head);
  }
  return head;
}

function toArray(head) {
  const out = [];
  for (let node = head; node; node = node.next) out.push(node.val);
  return out;
}

function reverse(head) {
  let prev = null;
  let curr = head;
  while (curr) {
    const next = curr.next;
    curr.next = prev;
    prev = curr;
    curr = next;
  }
  return prev;
}

function insertAfter(node, val) {
  const newNode = new ListNode(val, node.next);
  node.next = newNode;
  return newNode;
}

function removeAfter(node) {
  if (!node.next) return null;
  const removed = node.next;
  node.next = removed.next;
  return removed;
}

console.log(toArray(reverse(build([1, 2, 3]))));`,
          tests: [
            { input: "toArray(reverse(build([])))", expected: "[]" },
            { input: "toArray(reverse(build([1])))", expected: "[1]" },
            { input: "toArray(reverse(build([1,2,3])))", expected: "[3,2,1]" },
            { input: "toArray(reverse(build([1,2])))", expected: "[2,1]" },
            {
              input:
                "(() => { const h = build([1,3]); insertAfter(h, 2); return toArray(h); })()",
              expected: "[1,2,3]",
            },
            {
              input:
                "(() => { const h = build([1,2,3]); removeAfter(h); return toArray(h); })()",
              expected: "[1,3]",
            },
            {
              input:
                "(() => { const h = build([1]); removeAfter(h); return toArray(h); })()",
              expected: "[1]",
            },
          ],
        },
        {
          kind: "your_turn",
          prompt:
            "The reverse loop saves `next` before rewiring. Describe the exact list state after the first iteration if that line is moved after `curr.next = prev`, and explain why the bug is invisible on a one-node list.",
        },
        {
          kind: "recap",
          points: [
            "Reverse rewires prev/curr/next in one pass; the invariant is a reversed prefix plus an untouched suffix.",
            "Save `next` before overwriting `curr.next`, or the rest of the list is lost.",
            "Insert/delete after a known node is two writes; deleting the node itself needs its predecessor or a doubly linked list.",
            "Iterative reverse is O(n) time and O(1) space; the recursive version costs O(n) stack.",
          ],
        },
      ],
      sources: [
        {
          label: "Open Data Structures, ch. 3 — Linked Lists",
          url: "https://opendatastructures.org/ods-java/3_Linked_Lists.html",
        },
        {
          label: "Tech Interview Handbook — Linked List",
          url: "https://www.techinterviewhandbook.org/algorithms/linked-list/",
        },
      ],
      attribution:
        "Synthesis of Open Data Structures ch. 3 (Morin) on pointer operations and the Tech Interview Handbook's linked-list chapter.",
    },
    {
      slug: "cycle-detection",
      title: "Cycle detection (Floyd)",
      sections: [
        {
          kind: "scenario",
          title: "The problem",
          body: `
            <p>A web crawler follows <code>next</code> links from page to page. A malformed site links back to an earlier page, and the crawler loops forever. Recording every visited page in a <code>Set</code> stops it, but the Set grows with the crawl — for a million pages, that is a million entries just to answer "am I repeating?".</p>
            <p>Floyd's algorithm answers the same question with two pointers and no extra memory. It is the standard solution to "detect a cycle" and the basis for finding where the cycle begins.</p>
          `,
        },
        {
          kind: "concept",
          title: "Tortoise and hare",
          body: `
            <p>Start both pointers at the head. The slow pointer moves one node per step; the fast pointer moves two. If the list ends, the fast pointer reaches null and there is no cycle. If there is a cycle, both pointers eventually enter it, and the fast pointer — moving one node per step faster — closes the gap by one each step until they meet.</p>
            <p>Trace <code>1 → 2 → 3 → 4 → 5 → 2</code> (node 5 points back to node 2). Start slow = 1, fast = 1.</p>
            <ul>
              <li>Step 1: slow 2, fast 3.</li>
              <li>Step 2: slow 3, fast 5.</li>
              <li>Step 3: slow 4, fast 3 (5 → 2 → 3).</li>
              <li>Step 4: slow 5, fast 5. They meet at node 5.</li>
            </ul>
            <p>The loop condition is <code>fast &amp;&amp; fast.next</code>, not <code>fast</code>. The fast pointer jumps two nodes, so it needs two nodes to exist; checking only <code>fast</code> dereferences null when the list has an even number of nodes.</p>
          `,
        },
        {
          kind: "concept",
          title: "Why they must meet",
          body: `
            <p>Once both pointers are inside the cycle, consider their positions modulo the cycle length <code>L</code>. The slow pointer advances by 1 per step and the fast by 2, so the difference advances by 1 per step modulo <code>L</code>. A difference that increases by 1 must hit 0 within <code>L</code> steps, which means the pointers coincide.</p>
            <p>That argument also bounds the time. The tail has length <code>a</code> and the cycle <code>L</code>. The slow pointer enters the cycle after <code>a</code> steps; the fast pointer is already there. The meeting happens within <code>L</code> more steps, so the total is <code>O(a + L) = O(n)</code>.</p>
            <p>If there is no cycle, the fast pointer reaches null after about <code>n/2</code> steps, which is also <code>O(n)</code>. The algorithm never allocates and never modifies the list.</p>
          `,
        },
        {
          kind: "concept",
          title: "Finding the cycle start",
          body: `
            <p>Meeting proves a cycle exists; it does not say where it starts. Reset one pointer to the head, keep the other at the meeting point, and advance both one step at a time. They meet at the entry node.</p>
            <p>Proof: let <code>a</code> be the distance from the head to the entry, <code>b</code> the distance from the entry to the meeting point, and <code>L</code> the cycle length. The slow pointer travelled <code>a + b</code>. The fast pointer travelled the same plus some whole number of laps: <code>a + b + kL</code>. Fast is twice slow, so <code>a + b + kL = 2(a + b)</code>, which gives <code>a = kL − b</code>.</p>
            <p>From the meeting point, the remaining distance forward to the entry is <code>L − b</code>. Since <code>a = kL − b = (k − 1)L + (L − b)</code>, walking <code>a</code> steps from the head arrives at the entry at the same moment as walking <code>L − b</code> steps from the meeting point. Both pointers move one step at a time, so they meet there.</p>
            <p>Trace the earlier list: <code>a = 1</code> (head 1 to entry 2), <code>b = 3</code> (2 → 3 → 4 → 5), <code>L = 4</code>. The meeting is at 5; reset one pointer to 1. Step: 1 → 2 and 5 → 2. They meet at 2, the entry.</p>
          `,
        },
        {
          kind: "concept",
          title: "What it costs, and where it breaks",
          body: `
            <p>Time is <code>O(n)</code>, space is <code>O(1)</code>. The visited-<code>Set</code> alternative is <code>O(n)</code> time and <code>O(n)</code> space; it is simpler and it also tells you the first repeated node directly, which is why it is a reasonable first answer in an interview before you optimise.</p>
            <p>The failure modes are pointer bugs. Checking <code>fast</code> without <code>fast.next</code> throws on an even-length list. Moving the fast pointer three steps breaks the modular argument — the gap can jump over zero. Mutating the list to mark visited nodes (for example, negating values) is <code>O(1)</code> space but destroys the data and fails on immutable or shared nodes.</p>
            <p>Floyd's algorithm also assumes a single successor per node. A graph with branching needs DFS with colours (white/grey/black), not two pointers.</p>
            <p>Brent's algorithm is the constant-factor variant: a "teleport" pointer stays put while a hare advances one node per step, and whenever the step count reaches a power of two the teleport jumps to the hare. A cycle is detected when the hare returns to the teleport node. It uses fewer pointer moves than Floyd because only one pointer advances per step, which is why implementations that care about the constant factor prefer it. Floyd is still the usual choice when the entry node is needed, because its reset argument is short enough to reproduce under pressure.</p>
          `,
        },
        {
          kind: "visual",
          title: "Tortoise and hare meet",
          frames: [
            {
              id: "f1",
              kind: "linkedlist",
              caption:
                "Tortoise and hare on 1 -> 2 -> 3 -> 4 -> 5 -> 2 (cycle). Slow moves one, fast moves two: slow 2, fast 3; slow 3, fast 5; slow 4, fast 3; slow 5, fast 5 — they meet at 5.",
              state: {
                kind: "linkedlist",
                nodes: [
                  { value: 1, next: "2" },
                  { value: 2, next: "3" },
                  { value: 3, next: "4" },
                  { value: 4, next: "5" },
                  { value: 5, next: "2" },
                ],
                head: "1",
              },
            },
            {
              id: "f2",
              kind: "linkedlist",
              caption:
                "Reset one pointer to the head, keep the other at the meeting point, and advance both one step at a time; they meet at the cycle entry.",
              state: {
                kind: "linkedlist",
                nodes: [
                  { value: 1, next: "2" },
                  { value: 2, next: "3" },
                  { value: 3, next: "4" },
                  { value: 4, next: "5" },
                  { value: 5, next: "2" },
                ],
                head: "1",
              },
            },
          ],
        },
        {
          kind: "code",
          title: "Has cycle, and where it starts",
          language: "javascript",
          starter: `class ListNode {
  constructor(val, next = null) {
    this.val = val;
    this.next = next;
  }
}

function build(vals) {
  let head = null;
  for (let i = vals.length - 1; i >= 0; i--) {
    head = new ListNode(vals[i], head);
  }
  return head;
}

function hasCycle(head) {
  // TODO: Floyd's tortoise and hare.
  return false;
}

function cycleStart(head) {
  // TODO: return the entry node, or null if there is no cycle.
  return null;
}

console.log(hasCycle(build([1, 2, 3])));`,
          solution: `class ListNode {
  constructor(val, next = null) {
    this.val = val;
    this.next = next;
  }
}

function build(vals) {
  let head = null;
  for (let i = vals.length - 1; i >= 0; i--) {
    head = new ListNode(vals[i], head);
  }
  return head;
}

function hasCycle(head) {
  let slow = head;
  let fast = head;
  while (fast && fast.next) {
    slow = slow.next;
    fast = fast.next.next;
    if (slow === fast) return true;
  }
  return false;
}

function cycleStart(head) {
  let slow = head;
  let fast = head;
  while (fast && fast.next) {
    slow = slow.next;
    fast = fast.next.next;
    if (slow === fast) {
      let p = head;
      while (p !== slow) {
        p = p.next;
        slow = slow.next;
      }
      return p;
    }
  }
  return null;
}

console.log(hasCycle(build([1, 2, 3])));`,
          tests: [
            { input: "hasCycle(null)", expected: "false" },
            { input: "hasCycle(build([1]))", expected: "false" },
            { input: "hasCycle(build([1,2,3]))", expected: "false" },
            {
              input:
                "(() => { const h = build([1,2,3,4]); h.next.next.next.next = h.next; return hasCycle(h); })()",
              expected: "true",
            },
            {
              input:
                "(() => { const h = build([1,2,3,4]); h.next.next.next.next = h.next; const s = cycleStart(h); return s ? s.val : -1; })()",
              expected: "2",
            },
            {
              input:
                "(() => { const h = build([1,2,3,4]); h.next.next.next.next = h; const s = cycleStart(h); return s ? s.val : -1; })()",
              expected: "1",
            },
            { input: "cycleStart(build([1,2,3]))", expected: "null" },
          ],
        },
        {
          kind: "your_turn",
          prompt:
            "The proof says `a = kL − b`. Explain why walking `a` steps from the head and `L − b` steps from the meeting point arrive at the same node, and why the algorithm still works when `k > 1`.",
        },
        {
          kind: "recap",
          points: [
            "Floyd moves slow by 1 and fast by 2; they meet inside any cycle, and fast reaching null proves none.",
            "The gap closes by one per step, so the meeting happens within one cycle length.",
            "Reset one pointer to the head and advance both by one to find the entry: a = kL − b.",
            "O(n) time, O(1) space; guard `fast.next`, and use DFS colours for graphs with branching.",
          ],
        },
      ],
      sources: [
        {
          label: "CP-Algorithms — Tortoise and Hare",
          url: "https://cp-algorithms.com/others/tortoise_and_hare.html",
        },
        {
          label: "VisuAlgo — Linked List",
          url: "https://visualgo.net/en/list",
        },
      ],
      attribution:
        "Synthesis of CP-Algorithms' tortoise-and-hare notes and VisuAlgo's linked-list visualisation.",
    },
    {
      slug: "merge-lists",
      title: "Merge two sorted lists",
      sections: [
        {
          kind: "scenario",
          title: "The problem",
          body: `
            <p>Two services emit sorted event logs, and a dashboard must show them interleaved in time order. Copying both into an array and sorting is <code>O((n+m) log(n+m))</code>; the logs are already sorted, so the merge step alone is <code>O(n+m)</code>. With linked lists, the merge can splice existing nodes instead of allocating a new array.</p>
            <p>The same merge is the combine step of merge sort on a linked list, the implementation of "merge k sorted lists" with a heap, and the reason two sorted streams can be joined in one pass.</p>
          `,
        },
        {
          kind: "concept",
          title: "Two pointers and a dummy head",
          body: `
            <p>Create a dummy node and a <code>tail</code> pointer at it. While both lists are non-empty, compare their heads, attach the smaller one to <code>tail.next</code>, and advance that list. When one list is exhausted, attach the other in one step. Return <code>dummy.next</code>.</p>
            <p>Trace <code>merge(1 → 3 → 5, 2 → 4 → 6)</code>:</p>
            <ul>
              <li>compare 1 and 2 → attach 1, advance <code>l1</code> to 3.</li>
              <li>compare 3 and 2 → attach 2, advance <code>l2</code> to 4.</li>
              <li>compare 3 and 4 → attach 3, advance <code>l1</code> to 5.</li>
              <li>compare 5 and 4 → attach 4, advance <code>l2</code> to 6.</li>
              <li>compare 5 and 6 → attach 5, advance <code>l1</code> to null.</li>
              <li><code>l1</code> is exhausted, so attach the rest of <code>l2</code>: 6.</li>
            </ul>
            <p>Result: <code>1 → 2 → 3 → 4 → 5 → 6</code>.</p>
            <p>The dummy node is not part of the answer; it exists so that <code>tail.next = …</code> always has a target. Without it, the first attachment would need a branch to set <code>head</code> instead.</p>
          `,
        },
        {
          kind: "concept",
          title: "Why the remainder attaches in O(1)",
          body: `
            <p>When one list is exhausted, the other is already sorted and already linked. Its head is the smallest remaining node, and every node after it is larger and correctly ordered. Attaching that head to <code>tail.next</code> therefore attaches the whole remainder, not just one node. No loop is needed.</p>
            <p>That also bounds the comparisons. Each comparison attaches exactly one node, and once a list is exhausted no further comparisons happen, so merging <code>n</code> and <code>m</code> nodes performs at most <code>n + m − 1</code>. When the lists are wildly unbalanced — one node against a million — the merge does one comparison and then attaches the million-node remainder with a single pointer write. Concatenating and re-sorting the same inputs would cost <code>O(N log N)</code> for no reason.</p>
            <p>That is the difference between merging arrays and merging lists. An array merge must copy the remainder element by element, because array elements are values. A list merge moves a pointer, and the rest of the chain follows.</p>
            <p>The comparison uses <code>&lt;=</code>, not <code>&lt;</code>, to keep the merge stable: equal values from the first list come first, preserving their original relative order. That matters when the nodes carry a secondary key.</p>
          `,
        },
        {
          kind: "concept",
          title: "In place, and the merge-sort connection",
          body: `
            <p>The merge allocates one dummy node and no other nodes; the output reuses the input nodes. Extra space is <code>O(1)</code>, not <code>O(n + m)</code>. The input lists are consumed — after the merge, their nodes belong to the result, so the caller must not use the old heads.</p>
            <p>This merge is the combine step of merge sort on a linked list. Split the list at the midpoint with slow/fast pointers, sort each half recursively, and merge. The split is <code>O(n)</code>, the merge is <code>O(n)</code>, and the recursion has <code>log n</code> levels, giving <code>O(n log n)</code> time. The list version needs only <code>O(log n)</code> stack for the recursion, versus <code>O(n)</code> auxiliary space for the array version, which is why merge sort is the standard list sort.</p>
            <p>The split has its own bug: after the slow pointer stops at the midpoint, you must cut the list with <code>slow.next = null</code>. Forget the cut and the two halves are still one list, so the recursion never shrinks and overflows the stack. The cut is the base case's other half — the recursion only terminates because each half is strictly shorter.</p>
            <p>Bottom-up merge sort avoids the recursion entirely: start with runs of length 1, merge pairs, double the run length, repeat. That is <code>O(n log n)</code> time and <code>O(1)</code> space.</p>
          `,
        },
        {
          kind: "concept",
          title: "What it costs, and where it breaks",
          body: `
            <p>Time is <code>O(n + m)</code>: each comparison advances one pointer, and every node is attached exactly once. Space is <code>O(1)</code> beyond the dummy.</p>
            <p>The bugs are pointer bugs. Forgetting <code>tail = tail.next</code> after attaching makes every subsequent attachment overwrite the same link, producing a list of one node. Attaching the remainder to <code>tail</code> instead of <code>tail.next</code> drops the last comparison's node. Reading <code>l1.val</code> after <code>l1</code> becomes null throws; the loop condition must check both.</p>
            <p>Recursive merge is shorter but uses <code>O(n + m)</code> stack, which overflows on long lists. For <code>k</code> sorted lists, merging pairwise is <code>O(kN)</code> in the worst case; a min-heap of the <code>k</code> heads gives <code>O(N log k)</code>.</p>
            <p>Stability has a concrete consequence here. Merging <code>(1, a)</code> with <code>(1, b)</code> using <code>&lt;=</code> keeps <code>a</code> before <code>b</code>; using <code>&lt;</code> reverses them. If the nodes are events with the same timestamp, the tie-break silently changes arrival order — a bug that only appears when two events share a key, which is exactly when order matters.</p>
          `,
        },
        {
          kind: "visual",
          title: "Merge with a dummy head",
          frames: [
            {
              id: "f1",
              kind: "linkedlist",
              caption:
                "Dummy head + tail pointer: while both lists are non-empty, attach the smaller head to tail.next and advance the winning list. Trace merge(1 -> 3 -> 5, 2 -> 4 -> 6): result 1 -> 2 -> 3 -> 4 -> 5 -> 6.",
              state: {
                kind: "linkedlist",
                nodes: [
                  { value: 1, next: "2" },
                  { value: 2, next: "3" },
                  { value: 3, next: "4" },
                  { value: 4, next: "5" },
                  { value: 5, next: "6" },
                  { value: 6 },
                ],
                head: "1",
              },
            },
            {
              id: "f2",
              kind: "linkedlist",
              caption:
                "When one list is exhausted, attach the rest of the other in one step — the merge is O(n + m) and allocates no new nodes.",
              state: {
                kind: "linkedlist",
                nodes: [
                  { value: 1, next: "2" },
                  { value: 2, next: "3" },
                  { value: 3, next: "4" },
                  { value: 4, next: "5" },
                  { value: 5, next: "6" },
                  { value: 6 },
                ],
                head: "1",
              },
            },
          ],
        },
        {
          kind: "code",
          title: "Merge two sorted lists",
          language: "javascript",
          starter: `class ListNode {
  constructor(val, next = null) {
    this.val = val;
    this.next = next;
  }
}

function build(vals) {
  let head = null;
  for (let i = vals.length - 1; i >= 0; i--) {
    head = new ListNode(vals[i], head);
  }
  return head;
}

function toArray(head) {
  const out = [];
  for (let node = head; node; node = node.next) out.push(node.val);
  return out;
}

function merge(l1, l2) {
  // TODO: dummy head + tail, then splice the remainder.
  return null;
}

console.log(toArray(merge(build([1, 3]), build([2, 4]))));`,
          solution: `class ListNode {
  constructor(val, next = null) {
    this.val = val;
    this.next = next;
  }
}

function build(vals) {
  let head = null;
  for (let i = vals.length - 1; i >= 0; i--) {
    head = new ListNode(vals[i], head);
  }
  return head;
}

function toArray(head) {
  const out = [];
  for (let node = head; node; node = node.next) out.push(node.val);
  return out;
}

function merge(l1, l2) {
  const dummy = new ListNode(0);
  let tail = dummy;
  while (l1 && l2) {
    if (l1.val <= l2.val) {
      tail.next = l1;
      l1 = l1.next;
    } else {
      tail.next = l2;
      l2 = l2.next;
    }
    tail = tail.next;
  }
  tail.next = l1 || l2;
  return dummy.next;
}

console.log(toArray(merge(build([1, 3]), build([2, 4]))));`,
          tests: [
            { input: "toArray(merge(null, null))", expected: "[]" },
            {
              input: "toArray(merge(build([1,3,5]), build([2,4,6])))",
              expected: "[1,2,3,4,5,6]",
            },
            {
              input: "toArray(merge(build([]), build([1,2])))",
              expected: "[1,2]",
            },
            {
              input: "toArray(merge(build([1,2]), build([])))",
              expected: "[1,2]",
            },
            {
              input: "toArray(merge(build([1,1,2]), build([1,3])))",
              expected: "[1,1,1,2,3]",
            },
            {
              input: "toArray(merge(build([-3,0]), build([-1,2])))",
              expected: "[-3,-1,0,2]",
            },
          ],
        },
        {
          kind: "your_turn",
          prompt:
            "Explain why `tail.next = l1 || l2` attaches the entire remainder in O(1), and why the same line would be wrong if the inputs were arrays.",
        },
        {
          kind: "recap",
          points: [
            "Merge walks two pointers, attaching the smaller head each time: O(n + m) time.",
            "A dummy head removes the first-node special case; the remainder attaches in one pointer write.",
            "`<=` preserves stability; the merge is in place and consumes the inputs.",
            "This is merge sort's combine step; on lists it gives O(n log n) time and O(1) extra space.",
          ],
        },
      ],
      sources: [
        {
          label: "GeeksforGeeks — Merge Two Sorted Linked Lists",
          url: "https://www.geeksforgeeks.org/merge-two-sorted-linked-lists/",
        },
        {
          label: "Tech Interview Handbook — Linked List",
          url: "https://www.techinterviewhandbook.org/algorithms/linked-list/",
        },
      ],
      attribution:
        "Synthesis of GeeksforGeeks' merge-two-sorted-lists walkthrough and the Tech Interview Handbook's linked-list chapter.",
    },
  ],
  task: {
    brief:
      "Reverse a linked list iteratively. The start code swaps values instead of rewiring pointers (O(n) space, and breaks node identity). Fix it to rewire pointers in O(1) space.",
    startState: {
      data: { approach: "swap-values" },
      completedSteps: [],
      criteriaMet: [],
      attempts: 0,
      revealed: [],
      updatedAt: new Date().toISOString(),
    },
    solutionState: {
      data: { approach: "rewire-pointers" },
      completedSteps: ["rewire"],
      criteriaMet: ["o1-space"],
      attempts: 1,
      revealed: [],
      updatedAt: new Date().toISOString(),
    },
    steps: [
      {
        id: "rewire",
        title: "Rewire pointers",
        brief: "Use prev/curr/next to reverse links in place.",
        hint: "Save next, point curr.next to prev, advance all three.",
        reveal:
          "const next = curr.next; curr.next = prev; prev = curr; curr = next;",
        check: (s) => {
          const d = s.data as { approach: string };
          return {
            passed: d.approach === "rewire-pointers",
            progress: d.approach === "rewire-pointers" ? "1/1" : "0/1",
          };
        },
      },
    ],
    passCriteria: [
      {
        id: "o1-space",
        label: "O(1) extra space via pointer rewiring",
        required: true,
        assert: (s) => {
          const d = s.data as { approach: string };
          return d.approach === "rewire-pointers";
        },
        explain: "Swapping values uses O(n) space and breaks node identity.",
      },
    ],
  },
  interviewByte: {
    shape: "Reverse a linked list and detect a cycle.",
    strongAnswer:
      "Reverse: prev/curr/next in O(n) time O(1) space. Cycle: Floyd's tortoise and hare O(n) time O(1) space.",
    trap: "Using a stack/array for reverse (O(n) space) when O(1) is expected.",
  },
  recap: [
    "Node = value + next; access is O(n), splicing after a known node is O(1).",
    "Reverse in O(1) space via pointer rewiring; save next before overwriting it.",
    "Floyd's cycle detection: O(n) time, O(1) space; reset to find the entry.",
    "Merge two sorted lists with a dummy head: O(n + m) time, O(1) space.",
  ],
  attribution:
    "Synthesis of Open Data Structures ch. 3, CP-Algorithms, GeeksforGeeks and the Tech Interview Handbook.",
};
