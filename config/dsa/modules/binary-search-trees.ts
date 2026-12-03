import type { DsaModule } from "../types";

export const binarySearchTreesModule: DsaModule = {
  slug: "binary-search-trees",
  order: 12,
  part: 2,
  partTitle: "Patterns",
  title: "Binary Search Trees",
  description: "BST property, insert/delete/search, validation, LCA.",
  kind: "lesson",
  story:
    "A BST gives O(log n) search/insert/delete when balanced — the bridge between arrays and hash maps.",
  chapters: [
    { slug: "bst-property", title: "BST property", lessonSlug: "bst-property" },
    { slug: "operations", title: "Operations", lessonSlug: "operations" },
    { slug: "problems", title: "BST problems", lessonSlug: "bst-problems" },
  ],
  lessons: [
    {
      slug: "bst-property",
      title: "BST property",
      sections: [
        {
          kind: "scenario",
          title: "The problem",
          body: `
            <p>A configuration service stores feature rules in a binary tree and relies on the ordering to answer "is this rule enabled?" without scanning every entry. A junior engineer writes a validator that checks each node against its two children: the left child is smaller, the right child is larger, and every node passes. The validator returns true for a tree that is not a search tree.</p>
            <p>The counterexample is small. Root 10 has left child 5, and 5 has a right child 12. Locally, 12 is greater than 5, so the check passes. Globally, 12 sits in 10's left subtree and is greater than 10, so a search for 12 goes right at the root and never finds it. The property is about entire subtrees, not immediate children, and that distinction is the whole lesson.</p>
          `,
        },
        {
          kind: "concept",
          title: "The property is about subtrees",
          body: `
            <p>A binary search tree satisfies one invariant at every node: every value in the left subtree is strictly smaller than the node's value, and every value in the right subtree is strictly larger. "Every value in the subtree" is the load-bearing phrase. Checking <code>left.val &lt; node.val &lt; right.val</code> only tests the two roots of those subtrees, which says nothing about their descendants.</p>
            <p>Trace the counterexample <code>10(5(null, 12), 15)</code>. At the root, 5 &lt; 10 and 15 &gt; 10, so a child-only check passes. At node 5, its right child 12 &gt; 5, so that check passes too. But 12 is in the left subtree of 10 and 12 &gt; 10, so the invariant fails. A search for 12 compares with 10, goes left, compares with 5, goes right, and finds it — while a search for 11 compares with 10, goes left, compares with 5, goes right, compares with 12, goes left, and reports "not found". The tree's shape no longer predicts where values live, which is the only reason the structure exists.</p>
            <p>Duplicates need an explicit policy. The strict version above rejects equal keys. Many implementations allow equal keys on the right and use <code>&lt;=</code> on the left, or keep a count per node. Whichever policy is chosen, the validator and every operation must agree on it; a validator that rejects duplicates while insert places them on the right produces a tree that fails its own check.</p>
          `,
        },
        {
          kind: "concept",
          title: "Range propagation",
          body: `
            <p>The standard validator carries an allowed interval down the recursion. The root may be anything: <code>(−∞, +∞)</code>. Going left narrows the upper bound to the node's value; going right narrows the lower bound. A node is valid only if <code>lo &lt; node.val &lt; hi</code>. When the recursion reaches null, that path is valid.</p>
            <p>Trace the valid tree <code>8(3(1, 6), 10(null, 14))</code>. Root 8 gets <code>(−∞, ∞)</code>. Left child 3 gets <code>(−∞, 8)</code>; its left 1 gets <code>(−∞, 3)</code> and its right 6 gets <code>(3, 8)</code>. Right child 10 gets <code>(8, ∞)</code>; its right 14 gets <code>(10, ∞)</code>. Every value lies inside its interval, so the tree is valid.</p>
            <p>Now run the counterexample. Node 12 is reached as the right child of 5, so its interval is <code>(5, 10)</code>. The check <code>5 &lt; 12 &lt; 10</code> fails, and the validator returns false at exactly the node the child-only check missed. The interval is the compressed form of "all ancestors' constraints", which is why one comparison per node is enough.</p>
            <p>Use <code>null</code> or infinities for the initial bounds, not <code>Number.MIN_SAFE_INTEGER</code>. A legitimate key can equal the sentinel, and the validator then rejects a valid tree. JavaScript's <code>-Infinity</code> and <code>Infinity</code> avoid the problem; languages with fixed-width integers need a separate boolean or a wider type.</p>
          `,
        },
        {
          kind: "concept",
          title: "The in-order alternative",
          body: `
            <p>A tree is a BST exactly when its in-order traversal is strictly increasing. The forward direction is the induction from the traversal lesson: in-order emits the left subtree, the node, then the right, and the invariant makes that concatenation sorted. The reverse direction: if the in-order sequence is sorted, then every value emitted before a node lies in its left subtree and is smaller, and every value after lies in its right subtree and is larger, so the invariant holds.</p>
            <p>Implementation is a single pass with a <code>prev</code> variable. Visit left, compare the current value with <code>prev</code> (it must be greater), set <code>prev</code>, visit right. Time is <code>O(n)</code> and stack space is <code>O(h)</code>, the same as the range validator. The range version can short-circuit earlier — it rejects as soon as a node is out of bounds, while the in-order version must reach the offending pair — but both are linear in the worst case.</p>
            <p>The in-order version is often easier to get right under pressure because it has one comparison and one variable, while the range version has two bounds and a direction. Its weakness is duplicates: with equal keys allowed, the sequence is non-decreasing and the strict comparison must become <code>&gt;=</code> with the duplicate policy stated. The range version has the same policy question, just in a different place.</p>
          `,
        },
        {
          kind: "concept",
          title: "What it costs, and where it breaks",
          body: `
            <p>Validation is <code>O(n)</code> time and <code>O(h)</code> space. Search, insert and delete are <code>O(h)</code>, where <code>h</code> is the height: about <code>log₂ n</code> for a balanced tree and <code>n</code> for a skewed one. The BST does not guarantee balance; it only guarantees ordering. That is why a BST built by inserting sorted input degenerates into a linked list, and why production indexes use self-balancing variants (AVL, red-black, B-tree) rather than a plain BST.</p>
            <p>The first failure is the child-only check, which accepts the 12-under-5 counterexample. The second is using <code>&lt;=</code> for both bounds, which accepts duplicates in a tree whose operations assume uniqueness. The third is an integer sentinel that collides with a real key. The fourth is recursion depth on a skewed tree — a million-node chain overflows the stack, so validation of untrusted input needs an explicit stack or a depth cap.</p>
            <p>The fifth is subtler: a tree can satisfy the ordering but share a subtree between two parents, or contain a cycle. Neither the range check nor the in-order check detects structural corruption, because both follow references and may visit a node twice or never terminate. Validating shape is a separate check from validating order.</p>
          `,
        },
        {
          kind: "visual",
          title: "BST validity through an allowed interval",
          frames: [
            {
              id: "f1",
              kind: "tree",
              caption:
                "Counterexample 10(5(null,12),15): the child-only check passes (5<10, 12>5) but 12 sits in 10's left subtree and 12 > 10, so the range check rejects it via interval (5,10).",
              state: {
                kind: "tree",
                nodes: [
                  { id: "n1", value: 10, left: "n2", right: "n3" },
                  { id: "n2", value: 5, left: "n4", right: "n5" },
                  { id: "n3", value: 15 },
                  { id: "n4", value: 12 },
                ],
                root: "n1",
                highlight: ["n1", "n2", "n5"],
              },
            },
            {
              id: "f2",
              kind: "tree",
              caption:
                "Valid tree 8(3(1,6),10(null,14)): root 8 gets (-inf, +inf); each left child narrows the upper bound, each right child narrows the lower; all values fit.",
              state: {
                kind: "tree",
                nodes: [
                  { id: "n1", value: 8, left: "n2", right: "n3" },
                  { id: "n2", value: 3, left: "n4", right: "n5" },
                  { id: "n3", value: 10, left: "n6", right: "n7" },
                  { id: "n4", value: 1 },
                  { id: "n5", value: 6, left: "n8", right: "n9" },
                  { id: "n6", value: 14 },
                  { id: "n8", value: 4 },
                  { id: "n9", value: 7 },
                ],
                root: "n1",
                highlight: ["n1"],
              },
            },
          ],
        },
        {
          kind: "code",
          title: "Validate BST with a range",
          language: "javascript",
          starter: `class TreeNode {
  constructor(val, left = null, right = null) {
    this.val = val;
    this.left = left;
    this.right = right;
  }
}

function tree(levelOrder) {
  if (levelOrder.length === 0 || levelOrder[0] === null) return null;
  const root = new TreeNode(levelOrder[0]);
  const queue = [root];
  let i = 1;
  while (i < levelOrder.length && queue.length > 0) {
    const node = queue.shift();
    if (i < levelOrder.length && levelOrder[i] !== null) {
      node.left = new TreeNode(levelOrder[i]);
      queue.push(node.left);
    }
    i++;
    if (i < levelOrder.length && levelOrder[i] !== null) {
      node.right = new TreeNode(levelOrder[i]);
      queue.push(node.right);
    }
    i++;
  }
  return root;
}

function isValidBST(root) {
  // TODO: carry (lo, hi) down the recursion.
  return true;
}

console.log(isValidBST(tree([2, 1, 3])));`,
          solution: `class TreeNode {
  constructor(val, left = null, right = null) {
    this.val = val;
    this.left = left;
    this.right = right;
  }
}

function tree(levelOrder) {
  if (levelOrder.length === 0 || levelOrder[0] === null) return null;
  const root = new TreeNode(levelOrder[0]);
  const queue = [root];
  let i = 1;
  while (i < levelOrder.length && queue.length > 0) {
    const node = queue.shift();
    if (i < levelOrder.length && levelOrder[i] !== null) {
      node.left = new TreeNode(levelOrder[i]);
      queue.push(node.left);
    }
    i++;
    if (i < levelOrder.length && levelOrder[i] !== null) {
      node.right = new TreeNode(levelOrder[i]);
      queue.push(node.right);
    }
    i++;
  }
  return root;
}

function isValidBST(root) {
  function check(node, lo, hi) {
    if (!node) return true;
    if (node.val <= lo || node.val >= hi) return false;
    return (
      check(node.left, lo, node.val) &&
      check(node.right, node.val, hi)
    );
  }
  return check(root, -Infinity, Infinity);
}

console.log(isValidBST(tree([2, 1, 3]))); // true`,
          tests: [
            { input: "isValidBST(null)", expected: "true" },
            { input: "isValidBST(tree([1]))", expected: "true" },
            { input: "isValidBST(tree([2,1,3]))", expected: "true" },
            {
              input: "isValidBST(tree([10,5,15,null,null,6,20]))",
              expected: "false",
            },
            { input: "isValidBST(tree([2,1,2]))", expected: "false" },
            {
              input: "isValidBST(tree([5,1,4,null,null,3,6]))",
              expected: "false",
            },
            { input: "isValidBST(tree([-5,-10,0]))", expected: "true" },
            {
              input: "isValidBST(tree([2147483647,2147483646]))",
              expected: "true",
            },
          ],
        },
        {
          kind: "your_turn",
          prompt:
            "The tree `10(5(null, 12), 15)` passes a child-only check but is not a BST. State the interval that node 12 should inherit, and explain why the in-order validator is equivalent to the range validator.",
        },
        {
          kind: "recap",
          points: [
            "The BST invariant constrains entire subtrees: all left values < node < all right values.",
            "A range validator carries (lo, hi) down the recursion; one comparison per node catches deep violations.",
            "In-order traversal is strictly increasing exactly when the tree is a BST.",
            "Search is O(h), not O(log n); sorted input degenerates a plain BST into a chain.",
          ],
        },
      ],
      sources: [
        {
          label: "VisuAlgo — Binary Search Tree",
          url: "https://visualgo.net/en/bst",
        },
        {
          label: "Open Data Structures, ch. 6 — Binary Trees",
          url: "https://opendatastructures.org/ods-java/6_Binary_Trees.html",
        },
      ],
      attribution:
        "Synthesis of VisuAlgo's BST operations and Open Data Structures ch. 6 (Morin) on the search-tree invariant and traversal order.",
    },
    {
      slug: "operations",
      title: "Insert, delete, search",
      sections: [
        {
          kind: "scenario",
          title: "The problem",
          body: `
            <p>An in-memory index stores user ids in a binary search tree so that lookups, insertions and deletions all avoid scanning the whole set. Search and insert are straightforward: follow the ordering until the key is found or a null child is reached. Deletion is where implementations break, because removing an internal node leaves a hole that must be filled without violating the ordering.</p>
            <p>The index must also handle the cases that a demo skips: deleting a leaf, deleting a node with one child, deleting the root, and deleting a node whose two subtrees are both non-empty. Each case has a different pointer fix, and getting one wrong produces a tree that still looks plausible while losing entire subtrees.</p>
          `,
        },
        {
          kind: "concept",
          title: "Search and insert",
          body: `
            <p>Search compares the target with the current node and moves left if it is smaller, right if it is larger, stopping on equality or null. The number of comparisons is the depth of the node, at most the height. Trace searching for 6 in <code>8(3(1, 6(4, 7)), 10(null, 14))</code>: 6 &lt; 8 → left to 3; 6 &gt; 3 → right to 6; equal → found in three comparisons.</p>
            <p>Insert follows the same path and attaches the new node at the first null. Inserting 5: 5 &lt; 8 → left; 5 &gt; 3 → right to 6; 5 &lt; 6 → left to 4; 5 &gt; 4 → right, which is null, so 5 becomes 4's right child. The shape is determined by insertion order: inserting sorted keys always goes right and produces a chain of height <code>n − 1</code>.</p>
            <p>Recursive insert returns the (possibly new) subtree root, which makes the null case uniform: <code>root = insert(root.left, val)</code> handles both "attach here" and "keep the existing child". The iterative version needs a parent pointer and a special case for the empty tree. Both are <code>O(h)</code>. Duplicates are a policy decision: ignore them, keep a count, or send them consistently to one side.</p>
          `,
        },
        {
          kind: "concept",
          title: "Delete: three cases",
          body: `
            <p>Deletion has three shapes. A <em>leaf</em> is removed by returning null to its parent. A node with <em>one child</em> is replaced by that child, which preserves the ordering because the entire subtree already satisfies the bounds of the removed node. A node with <em>two children</em> cannot be replaced by either child without violating the order, so it is replaced by its in-order successor: the smallest value in its right subtree.</p>
            <p>Trace deleting 3 from <code>8(3(1, 6(4, 7)), 10(null, 14))</code>. Node 3 has two children. Its right subtree is rooted at 6; the smallest value there is found by walking left from 6 to 4. Copy 4 into the node that held 3, then delete 4 from the right subtree. The result is <code>8(4(1, 6(null, 7)), 10(null, 14))</code>, and an in-order walk still yields sorted values. Node 4 was a leaf, so the second deletion is the easy case.</p>
            <p>Deleting the root uses the same rule: its successor is the minimum of the right subtree, or the maximum of the left if there is no right subtree. Deleting 8 from the same tree replaces it with 10, then deletes 10 from the right subtree, where 10 has only a right child 14 — the one-child case.</p>
          `,
        },
        {
          kind: "concept",
          title: "Why the successor works",
          body: `
            <p>Let the removed node be <code>x</code>, with left subtree <code>L</code> and right subtree <code>R</code>. Every value in <code>L</code> is less than <code>x</code>, and every value in <code>R</code> is greater. The successor <code>s</code> is the minimum of <code>R</code>, so <code>s</code> is greater than every value in <code>L</code> (they are all less than <code>x &lt; s</code>) and less than or equal to every other value in <code>R</code> (it is the minimum). Placing <code>s</code> at <code>x</code>'s position therefore satisfies both subtree bounds.</p>
            <p>Removing <code>s</code> from <code>R</code> is easy because the minimum of a subtree has no left child — if it had one, that child would be smaller and the minimum claim would be false. So the second deletion is the leaf or one-child case, never the two-child case. That is why deletion terminates after one successor transplant.</p>
            <p>The symmetric choice is the in-order predecessor, the maximum of the left subtree. Both preserve the ordering; they produce different tree shapes, and a long run of deletions using only one side can unbalance the tree. Production balanced trees rebalance after deletion for exactly this reason.</p>
          `,
        },
        {
          kind: "concept",
          title: "What it costs, and where it breaks",
          body: `
            <p>Search, insert and delete are <code>O(h)</code> time and <code>O(h)</code> stack for the recursive forms, <code>O(1)</code> extra for the iterative forms. The height is <code>O(log n)</code> only if the tree stays balanced; a plain BST does not, and sorted insertions make every operation <code>O(n)</code>. Space is <code>O(n)</code> for the nodes.</p>
            <p>The pointer bugs are specific. Forgetting to return the new subtree root from a recursive insert detaches the inserted node. Deleting a two-child node by copying the successor's value but forgetting to delete the successor duplicates it. Deleting a one-child node by returning the node itself instead of its child leaves a self-reference or loses the child. Deleting the root without updating the caller's reference leaves the old root reachable.</p>
            <p>The structural bug is assuming balance. A test suite that inserts random keys will usually pass; a production feed of increasing ids will produce a linked list and a stack overflow. If the workload is adversarial or sorted, use a balanced tree or a hash map, and state which operation needs order — a hash map gives <code>O(1)</code> lookup but no range queries or sorted iteration, which is the trade the BST is making.</p>
          `,
        },
        {
          kind: "visual",
          title: "BST insert and delete paths",
          frames: [
            {
              id: "f1",
              kind: "tree",
              caption:
                "Insert 5 into 8(3(1,6),10(null,14)): 5 < 8 -> left; 5 > 3 -> right to 6; 5 < 6 -> left to 4; 5 > 4 -> attach 5 as 4's right child.",
              state: {
                kind: "tree",
                nodes: [
                  { id: "n1", value: 8, left: "n2", right: "n3" },
                  { id: "n2", value: 3, left: "n4", right: "n5" },
                  { id: "n3", value: 10, left: "n6", right: "n13" },
                  { id: "n4", value: 1 },
                  { id: "n5", value: 6, left: "n8", right: "n9" },
                  { id: "n8", value: 4 },
                  { id: "n9", value: 7 },
                  { id: "n13", value: 14 },
                ],
                root: "n1",
              },
            },
            {
              id: "f2",
              kind: "tree",
              caption:
                "Insert done: 5 became 4's right child, so the subtree is 8(3(1,6(4,5,7)),10(null,14)). Insert order decides the shape, and sorted inserts degrade to a chain.",
              state: {
                kind: "tree",
                nodes: [
                  { id: "n1", value: 8, left: "n2", right: "n3" },
                  { id: "n2", value: 3, left: "n4", right: "n5" },
                  { id: "n3", value: 10, left: "n6", right: "n13" },
                  { id: "n4", value: 1 },
                  { id: "n5", value: 6, left: "n8", right: "n9" },
                  { id: "n8", value: 4, right: "n10" },
                  { id: "n9", value: 7 },
                  { id: "n10", value: 5 },
                  { id: "n13", value: 14 },
                ],
                root: "n1",
              },
            },
          ],
        },
        {
          kind: "code",
          title: "Insert, search, delete",
          language: "javascript",
          starter: `class TreeNode {
  constructor(val, left = null, right = null) {
    this.val = val;
    this.left = left;
    this.right = right;
  }
}

function tree(levelOrder) {
  if (levelOrder.length === 0 || levelOrder[0] === null) return null;
  const root = new TreeNode(levelOrder[0]);
  const queue = [root];
  let i = 1;
  while (i < levelOrder.length && queue.length > 0) {
    const node = queue.shift();
    if (i < levelOrder.length && levelOrder[i] !== null) {
      node.left = new TreeNode(levelOrder[i]);
      queue.push(node.left);
    }
    i++;
    if (i < levelOrder.length && levelOrder[i] !== null) {
      node.right = new TreeNode(levelOrder[i]);
      queue.push(node.right);
    }
    i++;
  }
  return root;
}

function inorder(root, out = []) {
  if (!root) return out;
  inorder(root.left, out);
  out.push(root.val);
  inorder(root.right, out);
  return out;
}

function search(root, val) {
  // TODO: return the node holding val, or null.
  return null;
}

function insert(root, val) {
  // TODO: attach at the first null; ignore duplicates.
  return root;
}

function remove(root, val) {
  // TODO: handle leaf, one child, and two children via successor.
  return root;
}

const root = tree([8, 3, 10, 1, 6, null, 14]);
console.log(inorder(insert(root, 5)));`,
          solution: `class TreeNode {
  constructor(val, left = null, right = null) {
    this.val = val;
    this.left = left;
    this.right = right;
  }
}

function tree(levelOrder) {
  if (levelOrder.length === 0 || levelOrder[0] === null) return null;
  const root = new TreeNode(levelOrder[0]);
  const queue = [root];
  let i = 1;
  while (i < levelOrder.length && queue.length > 0) {
    const node = queue.shift();
    if (i < levelOrder.length && levelOrder[i] !== null) {
      node.left = new TreeNode(levelOrder[i]);
      queue.push(node.left);
    }
    i++;
    if (i < levelOrder.length && levelOrder[i] !== null) {
      node.right = new TreeNode(levelOrder[i]);
      queue.push(node.right);
    }
    i++;
  }
  return root;
}

function inorder(root, out = []) {
  if (!root) return out;
  inorder(root.left, out);
  out.push(root.val);
  inorder(root.right, out);
  return out;
}

function search(root, val) {
  let cur = root;
  while (cur) {
    if (val === cur.val) return cur;
    cur = val < cur.val ? cur.left : cur.right;
  }
  return null;
}

function insert(root, val) {
  if (!root) return new TreeNode(val);
  if (val < root.val) root.left = insert(root.left, val);
  else if (val > root.val) root.right = insert(root.right, val);
  return root;
}

function remove(root, val) {
  if (!root) return null;
  if (val < root.val) {
    root.left = remove(root.left, val);
    return root;
  }
  if (val > root.val) {
    root.right = remove(root.right, val);
    return root;
  }
  if (!root.left) return root.right;
  if (!root.right) return root.left;
  let successor = root.right;
  while (successor.left) successor = successor.left;
  root.val = successor.val;
  root.right = remove(root.right, successor.val);
  return root;
}

const root = tree([8, 3, 10, 1, 6, null, 14]);
console.log(inorder(insert(root, 5)));`,
          tests: [
            {
              input: "search(tree([8,3,10,1,6]), 6).val",
              expected: "6",
            },
            {
              input: "search(tree([8,3,10,1,6]), 7)",
              expected: "null",
            },
            {
              input:
                "inorder(insert(tree([8,3,10,1,6,null,14,null,null,4,7,13]), 5))",
              expected: "[1,3,4,5,6,7,8,10,13,14]",
            },
            {
              input:
                "inorder(insert(tree([8,3,10,1,6,null,14,null,null,4,7,13]), 6))",
              expected: "[1,3,4,6,7,8,10,13,14]",
            },
            {
              input:
                "inorder(remove(tree([8,3,10,1,6,null,14,null,null,4,7,13]), 7))",
              expected: "[1,3,4,6,8,10,13,14]",
            },
            {
              input:
                "inorder(remove(tree([8,3,10,1,6,null,14,null,null,4,7,13]), 14))",
              expected: "[1,3,4,6,7,8,10,13]",
            },
            {
              input:
                "inorder(remove(tree([8,3,10,1,6,null,14,null,null,4,7,13]), 3))",
              expected: "[1,4,6,7,8,10,13,14]",
            },
            {
              input:
                "inorder(remove(tree([8,3,10,1,6,null,14,null,null,4,7,13]), 8))",
              expected: "[1,3,4,6,7,10,13,14]",
            },
            {
              input: "inorder(remove(tree([1]), 1))",
              expected: "[]",
            },
          ],
        },
        {
          kind: "your_turn",
          prompt:
            "Deleting a two-child node replaces it with the minimum of its right subtree. Prove that the successor has no left child, and explain why that makes the second deletion always easy.",
        },
        {
          kind: "recap",
          points: [
            "Search and insert follow the ordering to a null child; both are O(h).",
            "Delete has three cases: leaf, one child, two children via the in-order successor.",
            "The successor is the minimum of the right subtree, so it has no left child and its own removal is trivial.",
            "A plain BST does not balance: sorted inserts make every operation O(n), so production indexes use balanced variants.",
          ],
        },
      ],
      sources: [
        {
          label: "Open Data Structures, ch. 6 — Binary Trees",
          url: "https://opendatastructures.org/ods-java/6_Binary_Trees.html",
        },
        {
          label: "Princeton Algorithms, 3.2 — Binary Search Trees",
          url: "https://algs4.cs.princeton.edu/32bst/",
        },
      ],
      attribution:
        "Synthesis of Open Data Structures ch. 6 (Morin) on BST insertion and deletion and Princeton's 3.2 treatment of the successor.",
    },
    {
      slug: "bst-problems",
      title: "BST problems",
      sections: [
        {
          kind: "scenario",
          title: "The problem",
          body: `
            <p>A leaderboard service keeps scores in a binary search tree and receives three kinds of queries. "What is the 10th smallest score?" must not scan the tree. "What is the lowest common ancestor of these two players?" must answer from the ordering. "What is the sum of all scores between 500 and 700?" must skip whole subtrees instead of testing every node.</p>
            <p>All three exploit the same fact: the BST tells you which subtrees can possibly contain the answer. The kth-smallest query counts positions during an in-order walk, the LCA query walks down from the root, and the range-sum query prunes subtrees whose bounds fall outside the interval. Each is <code>O(h)</code> or <code>O(h + output)</code>, not <code>O(n)</code>, and the difference is the reason to keep the tree ordered at all.</p>
          `,
        },
        {
          kind: "concept",
          title: "Kth smallest via in-order",
          body: `
            <p>In-order traversal visits a BST's values in sorted order, so the kth value visited is the kth smallest. The naive implementation materialises the whole array and indexes it: <code>O(n)</code> time and <code>O(n)</code> space, which defeats the purpose. The iterative version stops after <code>k</code> pops, so it costs <code>O(h + k)</code> time and <code>O(h)</code> stack.</p>
            <p>Trace the tree <code>6(2(0, 4(3, 5)), 8(7, 9))</code> with <code>k = 3</code>. Push the left spine 6, 2, 0; pop 0 (count 1), move to its right (null); pop 2 (count 2), move to 4; push 4's left spine 4, 3; pop 3 (count 3) and return 3. The walk visited five nodes, not nine, and never built an array.</p>
            <p>The same idea answers "kth largest" by reversing the walk (right, node, left), and "rank of a value" by counting the left-subtree sizes along the search path. With subtree sizes stored per node, rank becomes <code>O(h)</code> rather than <code>O(h + k)</code>; that is the order-statistic tree, and it is why databases keep subtree counts in index nodes.</p>
          `,
        },
        {
          kind: "concept",
          title: "LCA in a BST",
          body: `
            <p>The lowest common ancestor of two values is the deepest node whose subtree contains both. In a general binary tree this needs a post-order search that returns matches upward. In a BST the ordering decides the direction: if both values are smaller than the current node, the LCA is in the left subtree; if both are larger, it is in the right; otherwise the values split across the node (or one equals the node), and the current node is the LCA.</p>
            <p>Trace <code>lca(2, 8)</code> in <code>6(2(0, 4), 8(7, 9))</code>. At 6, 2 &lt; 6 and 8 &gt; 6, so they split: the answer is 6. Trace <code>lca(2, 4)</code>: at 6 both are smaller, go left to 2; at 2, 4 &gt; 2 and 2 equals the node, so the answer is 2 — a node can be its own descendant for this purpose. Trace <code>lca(0, 4)</code>: at 6 go left; at 2, 0 &lt; 2 and 4 &gt; 2, split, answer 2.</p>
            <p>The loop is <code>O(h)</code> time and <code>O(1)</code> space, and it never needs parent pointers. The general-tree version is also <code>O(n)</code> worst case because it may have to explore both sides; the BST ordering removes that branch entirely. The proof is that the first node whose value lies between the two targets (inclusive) is the deepest node containing both, because any deeper node would exclude one of them.</p>
          `,
        },
        {
          kind: "concept",
          title: "Range sum and trimming",
          body: `
            <p>To sum all values in <code>[lo, hi]</code>, recurse with the bounds. If the node is null, return 0. If the node's value is less than <code>lo</code>, the entire left subtree is also less than <code>lo</code>, so only the right subtree can contribute. If the value is greater than <code>hi</code>, only the left subtree can contribute. Otherwise add the node and recurse both sides.</p>
            <p>The pruning is the point. A balanced tree with a narrow range visits <code>O(h + m)</code> nodes, where <code>m</code> is the number of values inside the range, instead of all <code>n</code>. In the worst case — a range covering everything — it visits all <code>n</code>, which is unavoidable because the output itself has <code>n</code> values. Trimming a BST to <code>[lo, hi]</code> uses the same logic destructively: return the trimmed left or right subtree when the node falls outside, and recurse on both sides when it falls inside.</p>
            <p>Range queries are the operation a hash map cannot do efficiently. A hash map answers exact-key lookups in <code>O(1)</code> but has no order, so a range query must scan every key. The BST's <code>O(log n + m)</code> range scan is the reason ordered indexes survive alongside hash tables in every database.</p>
          `,
        },
        {
          kind: "concept",
          title: "What it costs, and where it breaks",
          body: `
            <p>Kth smallest is <code>O(h + k)</code> time and <code>O(h)</code> space; with subtree sizes it is <code>O(h)</code>. LCA is <code>O(h)</code> time and <code>O(1)</code> space iteratively. Range sum is <code>O(h + m)</code>, where <code>m</code> is the number of reported values. All inherit the tree's height, so a skewed BST turns every one of them into <code>O(n)</code>.</p>
            <p>The failures are boundary and state bugs. A <code>k</code> of 0 or greater than <code>n</code> must be rejected or return null; silently returning the last value hides the caller's error. The LCA comparison must be inclusive when one target equals the node, or the loop walks past the answer. The range sum must use <code>&lt;</code> and <code>&gt;</code> consistently with the interval's inclusivity; an off-by-one at the boundary drops or double-counts a value. And the iterative in-order walk must push the entire left spine before popping, or it visits the root before its left subtree.</p>
            <p>The structural failure is the same as everywhere in this module: an unbalanced tree. If the input is sorted, the "BST" is a linked list and every <code>O(h)</code> claim becomes <code>O(n)</code>. The algorithm is right; the shape is the problem.</p>
          `,
        },
        {
          kind: "visual",
          title: "In-order walk answers kth smallest",
          frames: [
            {
              id: "f1",
              kind: "tree",
              caption:
                "In-order visits left, node, right — on 6(2(0,4(3,5)),8(7,9)) that is 0, 2, 3, 4, 5, 6, 7, 8, 9.",
              state: {
                kind: "tree",
                nodes: [
                  { id: "n1", value: 6, left: "n2", right: "n3" },
                  { id: "n2", value: 2, left: "n4", right: "n5" },
                  { id: "n3", value: 8, left: "n6", right: "n7" },
                  { id: "n4", value: 0 },
                  { id: "n5", value: 4, left: "n9", right: "n10" },
                  { id: "n6", value: 7 },
                  { id: "n7", value: 9 },
                  { id: "n9", value: 3 },
                  { id: "n10", value: 5 },
                ],
                root: "n1",
                highlight: ["n4"],
              },
            },
            {
              id: "f2",
              kind: "tree",
              caption:
                "k = 3: the third value visited is 3, so the kth smallest is 3 — no array built, just counted pops.",
              state: {
                kind: "tree",
                nodes: [
                  { id: "n1", value: 6, left: "n2", right: "n3" },
                  { id: "n2", value: 2, left: "n4", right: "n5" },
                  { id: "n3", value: 8, left: "n6", right: "n7" },
                  { id: "n4", value: 0 },
                  { id: "n5", value: 4, left: "n9", right: "n10" },
                  { id: "n6", value: 7 },
                  { id: "n7", value: 9 },
                  { id: "n9", value: 3 },
                  { id: "n10", value: 5 },
                ],
                root: "n1",
                highlight: ["n9"],
              },
            },
          ],
        },
        {
          kind: "code",
          title: "Kth smallest and LCA",
          language: "javascript",
          starter: `class TreeNode {
  constructor(val, left = null, right = null) {
    this.val = val;
    this.left = left;
    this.right = right;
  }
}

function tree(levelOrder) {
  if (levelOrder.length === 0 || levelOrder[0] === null) return null;
  const root = new TreeNode(levelOrder[0]);
  const queue = [root];
  let i = 1;
  while (i < levelOrder.length && queue.length > 0) {
    const node = queue.shift();
    if (i < levelOrder.length && levelOrder[i] !== null) {
      node.left = new TreeNode(levelOrder[i]);
      queue.push(node.left);
    }
    i++;
    if (i < levelOrder.length && levelOrder[i] !== null) {
      node.right = new TreeNode(levelOrder[i]);
      queue.push(node.right);
    }
    i++;
  }
  return root;
}

function kthSmallest(root, k) {
  // TODO: iterative in-order, stop at the kth pop.
  return null;
}

function lca(root, p, q) {
  // TODO: walk down until the values split.
  return null;
}

const root = tree([6, 2, 8, 0, 4, 7, 9, null, null, 3, 5]);
console.log(kthSmallest(root, 3), lca(root, 2, 8).val);`,
          solution: `class TreeNode {
  constructor(val, left = null, right = null) {
    this.val = val;
    this.left = left;
    this.right = right;
  }
}

function tree(levelOrder) {
  if (levelOrder.length === 0 || levelOrder[0] === null) return null;
  const root = new TreeNode(levelOrder[0]);
  const queue = [root];
  let i = 1;
  while (i < levelOrder.length && queue.length > 0) {
    const node = queue.shift();
    if (i < levelOrder.length && levelOrder[i] !== null) {
      node.left = new TreeNode(levelOrder[i]);
      queue.push(node.left);
    }
    i++;
    if (i < levelOrder.length && levelOrder[i] !== null) {
      node.right = new TreeNode(levelOrder[i]);
      queue.push(node.right);
    }
    i++;
  }
  return root;
}

function kthSmallest(root, k) {
  const stack = [];
  let cur = root;
  while (cur || stack.length > 0) {
    while (cur) {
      stack.push(cur);
      cur = cur.left;
    }
    cur = stack.pop();
    k--;
    if (k === 0) return cur.val;
    cur = cur.right;
  }
  return null;
}

function lca(root, p, q) {
  let cur = root;
  while (cur) {
    if (p < cur.val && q < cur.val) cur = cur.left;
    else if (p > cur.val && q > cur.val) cur = cur.right;
    else return cur;
  }
  return null;
}

const root = tree([6, 2, 8, 0, 4, 7, 9, null, null, 3, 5]);
console.log(kthSmallest(root, 3), lca(root, 2, 8).val); // 3 6`,
          tests: [
            {
              input: "kthSmallest(tree([6,2,8,0,4,7,9,null,null,3,5]), 1)",
              expected: "0",
            },
            {
              input: "kthSmallest(tree([6,2,8,0,4,7,9,null,null,3,5]), 3)",
              expected: "3",
            },
            {
              input: "kthSmallest(tree([6,2,8,0,4,7,9,null,null,3,5]), 9)",
              expected: "9",
            },
            { input: "kthSmallest(tree([1]), 1)", expected: "1" },
            {
              input: "kthSmallest(tree([6,2,8,0,4,7,9,null,null,3,5]), 10)",
              expected: "null",
            },
            {
              input: "lca(tree([6,2,8,0,4,7,9,null,null,3,5]), 2, 8).val",
              expected: "6",
            },
            {
              input: "lca(tree([6,2,8,0,4,7,9,null,null,3,5]), 2, 4).val",
              expected: "2",
            },
            {
              input: "lca(tree([6,2,8,0,4,7,9,null,null,3,5]), 0, 4).val",
              expected: "2",
            },
            {
              input: "lca(tree([6,2,8,0,4,7,9,null,null,3,5]), 3, 5).val",
              expected: "4",
            },
          ],
        },
        {
          kind: "your_turn",
          prompt:
            "Kth smallest stops after k in-order pops, while the array version visits all n nodes. Explain why the iterative walk can stop early, and why a hash map cannot answer the range-sum query in O(log n + m).",
        },
        {
          kind: "recap",
          points: [
            "In-order visits a BST in sorted order, so the kth pop is the kth smallest: O(h + k), or O(h) with subtree sizes.",
            "BST LCA walks down while both targets are on the same side; the first split (or match) is the answer.",
            "Range queries prune whole subtrees outside the interval, giving O(h + m) instead of O(n).",
            "Every one of these inherits O(h); a skewed tree makes them all O(n), and k out of range must be handled explicitly.",
          ],
        },
      ],
      sources: [
        {
          label: "GeeksforGeeks — Kth Largest Element in a BST",
          url: "https://www.geeksforgeeks.org/kth-largest-element-in-bst-when-modification-to-bst-is-not-allowed/",
        },
        {
          label: "VisuAlgo — Binary Search Tree",
          url: "https://visualgo.net/en/bst",
        },
      ],
      attribution:
        "Synthesis of GeeksforGeeks' kth-smallest walkthrough and VisuAlgo's BST operations, with the LCA split argument and range pruning derived here.",
    },
  ],
  interviewByte: {
    shape: "Validate a binary search tree.",
    strongAnswer:
      "Recursive with a (min, max) range; O(n) time, O(h) space. Watch for the strict inequality.",
    trap: "Only checking immediate children instead of the whole subtree range.",
  },
  recap: [
    "BST: left < node < right.",
    "O(h) search/insert/delete.",
    "Delete two-child uses in-order successor.",
  ],
  attribution:
    "Synthesis of VisuAlgo, Open Data Structures ch. 6, Princeton 3.2 and GeeksforGeeks.",
};
