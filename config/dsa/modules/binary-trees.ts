import type { DsaModule } from "../types";

export const binaryTreesModule: DsaModule = {
  slug: "binary-trees",
  order: 5,
  part: 1,
  partTitle: "Core data structures",
  title: "Binary Trees",
  description:
    "Tree representation, traversals, height, diameter, and lowest common ancestor.",
  kind: "lesson+task",
  story:
    "Hierarchical data (org charts, file systems, DOM) is a tree. Knowing the traversals is knowing how to walk any of them.",
  chapters: [
    {
      slug: "representation",
      title: "Representation",
      lessonSlug: "representation",
    },
    { slug: "traversals", title: "Traversals", lessonSlug: "traversals" },
    {
      slug: "height-diameter",
      title: "Height & diameter",
      lessonSlug: "height-and-diameter",
    },
  ],
  lessons: [
    {
      slug: "representation",
      title: "Tree representation",
      sections: [
        {
          kind: "scenario",
          title: "The problem",
          body: `
            <p>A feature-flag evaluator walks a decision tree. Each node asks a yes/no question and has exactly two children: the branch to take when the answer is true and the branch when it is false. The tree has 100,000 nodes and is evaluated millions of times per day, so the representation is on the hot path.</p>
            <p>Storing each node's children in an array works, but every node pays for an array object and every branch pays for an indirection through it. A binary node with two named references is smaller, and the evaluator always knows which branch it wants. The cost is that the shape is now implicit: there is no index, no length, and no way to reach a node except by following references from the root.</p>
          `,
        },
        {
          kind: "concept",
          title: "A node, a root, and a recursive definition",
          body: `
            <p>A binary tree node holds a value and two references, <code>left</code> and <code>right</code>, either of which may be null. A tree is either empty (<code>root === null</code>) or a node whose left and right references point at two smaller trees. That recursive definition is why almost every tree algorithm is a recursive function with a null base case.</p>
            <p>Trace the tree <code>4(2(1, 3), 6(5, 7))</code>. The root is 4. Its left subtree is rooted at 2 and its right at 6. Node 1 is a leaf: both references are null. The <em>depth</em> of a node is the number of edges from the root (root depth 0); the <em>height</em> of a node is the number of edges on the longest path down to a leaf (leaf height 0). The height of the tree is the height of its root, which is 2 here. Some texts count nodes instead of edges, giving height 3; both conventions are common, and mixing them is a reliable source of off-by-one bugs.</p>
            <p>The root is the only node with no parent. Every other node has exactly one parent, which is what makes the structure a tree rather than a graph: there is exactly one path from the root to any node, and no cycles. A node with a second parent, or a child pointing back at an ancestor, is not a tree and will make recursive traversals loop forever.</p>
          `,
        },
        {
          kind: "concept",
          title: "Shapes, and why height is the whole story",
          body: `
            <p>A <em>perfect</em> binary tree fills every level: level 0 has 1 node, level 1 has 2, level <code>d</code> has at most <code>2<sup>d</sup></code>. A perfect tree of height <code>h</code> (edges) has <code>2<sup>h+1</sup> − 1</code> nodes. Inverting that, a tree with <code>n</code> nodes has height at least <code>⌈log₂(n + 1)⌉ − 1</code> when it is as bushy as possible.</p>
            <p>A <em>complete</em> tree fills every level except possibly the last, and fills the last level from left to right. That shape is what makes array storage possible, and it is the shape a heap maintains. A <em>skewed</em> tree gives every node only a left child (or only a right child); its height is <code>n − 1</code>, the worst possible.</p>
            <p>The gap between <code>log n</code> and <code>n</code> is why balance matters. A search that walks one root-to-leaf path costs <code>O(h)</code>: about 20 steps for a million nodes in a balanced tree, and a million steps in a skewed one. The representation does not change the algorithm; the shape changes the cost by five orders of magnitude. That is the entire motivation for the balanced trees and heaps in the next modules.</p>
          `,
        },
        {
          kind: "concept",
          title: "The array representation of a complete tree",
          body: `
            <p>A complete tree can be stored in an array with no pointers at all. Number the nodes level by level, left to right, starting at 0. Then the node at index <code>i</code> has its parent at <code>⌊(i − 1) / 2⌋</code>, its left child at <code>2i + 1</code>, and its right child at <code>2i + 2</code>. The formulas are pure arithmetic, so a child is one multiply-add away instead of a pointer chase.</p>
            <p>Trace the perfect tree <code>[4, 2, 6, 1, 3, 5, 7]</code>. Index 0 is 4. Its children are indices 1 and 2: 2 and 6. Index 1's children are 3 and 4: 1 and 3. Index 2's children are 5 and 6: 5 and 7. The parent of index 6 (value 7) is <code>⌊5 / 2⌋ = 2</code>, value 6. Every relationship in the drawing is recovered from the index alone.</p>
            <p>The catch is the word <em>complete</em>. If a tree has a gap — a missing left child but a present right child, or a deep branch with empty slots before it — the array must store nulls for the gaps, and the indices no longer correspond to a filled level order. A skewed tree of a million nodes stored this way would need <code>2<sup>1,000,000</sup></code> slots, which is why pointer-based storage exists at all. The array form is not a general replacement; it is the compact encoding of a shape that never has gaps.</p>
          `,
        },
        {
          kind: "concept",
          title: "What it costs, and where it breaks",
          body: `
            <p>Visiting every node is <code>O(n)</code> time. The recursive call stack is <code>O(h)</code>: logarithmic for a balanced tree, linear for a skewed one. That is the first failure mode — a million-node skewed tree overflows the JavaScript stack long before it finishes, and the error is a <code>RangeError</code> rather than a wrong answer, so it is at least loud. An explicit stack converts the recursion to heap memory, which is larger but not infinite.</p>
            <p>Memory per node is the second cost. A JavaScript object with a value and two references carries an object header plus three fields, typically tens of bytes; a million-node tree is tens of megabytes before any values are counted. An array of a million numbers is eight megabytes. Trees buy structure with memory, and that trade is worth stating before choosing one for a hot path.</p>
            <p>Three representation bugs recur. Mixing the height conventions (nodes versus edges) shifts every answer by one. Treating a node with one child as a leaf drops that child from every traversal. And constructing a "tree" that shares a subtree or contains a cycle produces an algorithm that visits more than <code>n</code> nodes or never terminates — the recursive definition assumes a genuine tree, and nothing in the data structure enforces it.</p>
          `,
        },
        {
          kind: "visual",
          title: "A node, a root, and the recursive shape",
          frames: [
            {
              id: "f1",
              kind: "tree",
              caption:
                "A binary node holds a value and left/right refs; a tree is empty when the root is null, or a node whose refs point at two smaller trees. Trace 4(2(1,3),6(5,7)): root 4, left subtree rooted at 2, right at 6.",
              state: {
                kind: "tree",
                nodes: [
                  { id: "n1", value: 4, left: "n2", right: "n5" },
                  { id: "n2", value: 2, left: "n3", right: "n4" },
                  { id: "n3", value: 1 },
                  { id: "n4", value: 3 },
                  { id: "n5", value: 6, left: "n6", right: "n7" },
                  { id: "n6", value: 5 },
                  { id: "n7", value: 7 },
                ],
                root: "n1",
                highlight: ["n1"],
              },
            },
            {
              id: "f2",
              kind: "tree",
              caption:
                "Depth counts edges from the root, which has depth 0; height is the longest downward path. For 4(2(1,3),6(5,7)) the root's height is 2.",
              state: {
                kind: "tree",
                nodes: [
                  { id: "n1", value: 4, left: "n2", right: "n5" },
                  { id: "n2", value: 2, left: "n3", right: "n4" },
                  { id: "n3", value: 1 },
                  { id: "n4", value: 3 },
                  { id: "n5", value: 6, left: "n6", right: "n7" },
                  { id: "n6", value: 5 },
                  { id: "n7", value: 7 },
                ],
                root: "n1",
                highlight: ["n1"],
              },
            },
          ],
        },
        {
          kind: "code",
          title: "Build from level order, count nodes",
          language: "javascript",
          starter: `class TreeNode {
  constructor(val, left = null, right = null) {
    this.val = val;
    this.left = left;
    this.right = right;
  }
}

function buildTree(levelOrder) {
  // TODO: rebuild the tree from a level-order array with nulls.
  return null;
}

function countNodes(root) {
  // TODO: count every node in the tree.
  return 0;
}

console.log(countNodes(buildTree([1, 2, 3])));`,
          solution: `class TreeNode {
  constructor(val, left = null, right = null) {
    this.val = val;
    this.left = left;
    this.right = right;
  }
}

function buildTree(levelOrder) {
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

function countNodes(root) {
  if (!root) return 0;
  return 1 + countNodes(root.left) + countNodes(root.right);
}

console.log(countNodes(buildTree([1, 2, 3]))); // 3`,
          tests: [
            { input: "countNodes(buildTree([]))", expected: "0" },
            { input: "countNodes(buildTree([1]))", expected: "1" },
            { input: "countNodes(buildTree([1,2,3]))", expected: "3" },
            { input: "countNodes(buildTree([1,null,2,3]))", expected: "3" },
            { input: "buildTree([1,2,3]).right.val", expected: "3" },
            { input: "buildTree([1,null,2,3]).right.left.val", expected: "3" },
            { input: "buildTree([1,2,3]).left.left", expected: "null" },
          ],
        },
        {
          kind: "your_turn",
          prompt:
            "A perfect tree has 2^(h+1) − 1 nodes. Derive the minimum height of a tree with n nodes, and explain why the array representation cannot store an arbitrary binary tree without wasting slots.",
        },
        {
          kind: "recap",
          points: [
            "A tree is a root plus two subtrees; a leaf is a node whose two references are null.",
            "Height ranges from log n for a perfect tree to n − 1 for a skewed one, and every root-to-leaf operation pays that height.",
            "A complete tree maps to an array by index arithmetic: parent ⌊(i−1)/2⌋, children 2i+1 and 2i+2.",
            "Recursive traversal costs O(h) stack; a skewed tree overflows it, so depth is a correctness concern, not just a cost.",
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
        "Synthesis of Open Data Structures ch. 6 (Morin) on the binary-tree ADT and Princeton's 3.2 material on tree shape and height.",
    },
    {
      slug: "traversals",
      title: "Traversals",
      sections: [
        {
          kind: "scenario",
          title: "The problem",
          body: `
            <p>A document renderer receives a tree of UI nodes and must produce three different outputs from it. Cloning the tree needs the parent created before its children, because a child is attached to a parent that must already exist. Computing each node's subtree size needs the children processed before the parent, because the size is one plus the two child sizes. Releasing the tree needs the children freed before the parent. And rendering a level-by-level preview needs every node at depth 0, then depth 1, and so on.</p>
            <p>All four outputs visit the same <code>n</code> nodes exactly once. The difference is <em>when</em> the parent is handled relative to its children. That single choice gives the three depth-first orders and the breadth-first order, and picking the wrong one produces a renderer that attaches children to nonexistent parents or a size that is always one.</p>
          `,
        },
        {
          kind: "concept",
          title: "The three depth-first orders",
          body: `
            <p>Pre-order visits the root, then the left subtree, then the right. In-order visits the left subtree, then the root, then the right. Post-order visits the left, then the right, then the root. The recursive code differs only in where the <code>push</code> sits; the traversal order differs completely.</p>
            <p>Trace the tree <code>4(2(1, 3), 6(5, 7))</code>:</p>
            <ul>
              <li>Pre-order: 4, then the left subtree (2, 1, 3), then the right (6, 5, 7) → <code>[4, 2, 1, 3, 6, 5, 7]</code>.</li>
              <li>In-order: left subtree (1, 2, 3), then 4, then right (5, 6, 7) → <code>[1, 2, 3, 4, 5, 6, 7]</code>.</li>
              <li>Post-order: left (1, 3, 2), right (5, 7, 6), then 4 → <code>[1, 3, 2, 5, 7, 6, 4]</code>.</li>
            </ul>
            <p>Each order has a natural job. Pre-order is for copying or serialising a tree: the parent is written before the children, so a reader can rebuild it top-down. Post-order is for anything computed from children — subtree sizes, heights, directory sizes, freeing memory — because the children's answers exist before the parent needs them. In-order is special to binary search trees, and the next section explains why.</p>
          `,
        },
        {
          kind: "concept",
          title: "Why in-order sorts a BST",
          body: `
            <p>A binary search tree satisfies: every value in a node's left subtree is smaller than the node, and every value in its right subtree is larger. In-order visits the entire left subtree, then the node, then the entire right subtree. By induction on the subtree height, the left visit emits its values in sorted order, the node is larger than all of them, and the right visit emits values larger than the node in sorted order. The concatenation is sorted.</p>
            <p>The base case is the empty subtree, which emits nothing. The inductive step is exactly the three-part concatenation. That is the whole proof, and it is why "validate a BST" can be implemented as "check the in-order sequence is strictly increasing" — a useful cross-check when the range-based validator feels error-prone.</p>
            <p>Duplicates break the clean statement. If the tree allows equal keys on the right, in-order emits non-decreasing rather than strictly increasing values, and the validator must use <code>&lt;=</code> accordingly. The traversal is still correct; the claim about sorted order just needs the tree's duplicate policy attached to it.</p>
          `,
        },
        {
          kind: "concept",
          title: "Recursion, explicit stacks, and level order",
          body: `
            <p>The recursive forms use the call stack, so space is <code>O(h)</code> and a skewed tree can overflow it. An explicit stack removes the engine limit but not the asymptotic cost: iterative in-order pushes every left spine, pops a node, emits it, then moves to its right child. The stack holds at most <code>h + 1</code> nodes, and the loop runs <code>n</code> times.</p>
            <p>Morris traversal removes the stack entirely. It temporarily threads each node's rightmost left-descendant back to the node, walks the tree, then removes the threads, giving <code>O(n)</code> time and <code>O(1)</code> space. The price is that it mutates the tree during the walk, which is unacceptable if another thread is reading it.</p>
            <p>Level order is not depth-first at all: it uses a queue. Enqueue the root; repeatedly dequeue a node, emit it, and enqueue its non-null children. The queue holds one frontier, so space is <code>O(w)</code> where <code>w</code> is the maximum width. For a perfect tree the last level holds about <code>n/2</code> nodes, so level order is <code>O(n)</code> space even though the depth-first orders are <code>O(log n)</code> on the same tree. Recording depth requires either a queue of <code>(node, depth)</code> pairs or a level-size loop that drains the queue once per level.</p>
          `,
        },
        {
          kind: "concept",
          title: "What it costs, and where it breaks",
          body: `
            <p>Every traversal is <code>O(n)</code> time: each node is entered once and each edge is followed twice (down and back). Depth-first space is <code>O(h)</code>; breadth-first space is <code>O(w)</code>. On a balanced tree those are <code>O(log n)</code> and <code>O(n)</code>; on a skewed tree they swap, with depth-first becoming <code>O(n)</code> and level order staying <code>O(1)</code>.</p>
            <p>The common bugs are ordering and null handling. Pushing the root before recursing left turns in-order into pre-order — the build task in this module is exactly that mistake. Forgetting the null base case throws on every leaf. Using level order but forgetting to record depth produces a flat list that cannot be reconstructed. And assuming a traversal is stable or sorted when the tree is not a BST is a category error: in-order is only sorted when the BST invariant holds.</p>
            <p>Reconstruction is the practical test of understanding. Pre-order plus in-order determines a binary tree uniquely: the first pre-order value is the root, its position in the in-order sequence splits the left and right subtrees, and the same split is applied recursively. Pre-order plus post-order does <em>not</em> determine a unique tree, because a node with one child is ambiguous. That asymmetry is a good interview question and a good check that the orders are understood rather than memorised.</p>
          `,
        },
        {
          kind: "visual",
          title: "In-order traversal",
          frames: [
            {
              id: "f1",
              kind: "tree",
              caption:
                "Tree: root 2, left 1, right 3. In-order visits left, root, right.",
              state: {
                kind: "tree",
                nodes: [
                  { id: "2", value: 2, left: "1", right: "3" },
                  { id: "1", value: 1 },
                  { id: "3", value: 3 },
                ],
                root: "2",
              },
            },
            {
              id: "f2",
              kind: "tree",
              caption: "Visit left subtree first: node 1.",
              state: {
                kind: "tree",
                nodes: [
                  { id: "2", value: 2, left: "1", right: "3" },
                  { id: "1", value: 1 },
                  { id: "3", value: 3 },
                ],
                root: "2",
                highlight: ["1"],
              },
            },
            {
              id: "f3",
              kind: "tree",
              caption: "Then the root: node 2.",
              state: {
                kind: "tree",
                nodes: [
                  { id: "2", value: 2, left: "1", right: "3" },
                  { id: "1", value: 1 },
                  { id: "3", value: 3 },
                ],
                root: "2",
                highlight: ["1", "2"],
              },
            },
            {
              id: "f4",
              kind: "tree",
              caption: "Then the right subtree: node 3. Result: [1, 2, 3].",
              state: {
                kind: "tree",
                nodes: [
                  { id: "2", value: 2, left: "1", right: "3" },
                  { id: "1", value: 1 },
                  { id: "3", value: 3 },
                ],
                root: "2",
                highlight: ["1", "2", "3"],
              },
            },
          ],
        },
        {
          kind: "code",
          title: "Pre-order, in-order, post-order",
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

function preorder(root, out = []) {
  // TODO: root, left, right.
  return out;
}

function inorder(root, out = []) {
  // TODO: left, root, right.
  return out;
}

function postorder(root, out = []) {
  // TODO: left, right, root.
  return out;
}

console.log(inorder(tree([4, 2, 6, 1, 3, 5, 7])));`,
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

function preorder(root, out = []) {
  if (!root) return out;
  out.push(root.val);
  preorder(root.left, out);
  preorder(root.right, out);
  return out;
}

function inorder(root, out = []) {
  if (!root) return out;
  inorder(root.left, out);
  out.push(root.val);
  inorder(root.right, out);
  return out;
}

function postorder(root, out = []) {
  if (!root) return out;
  postorder(root.left, out);
  postorder(root.right, out);
  out.push(root.val);
  return out;
}

console.log(inorder(tree([4, 2, 6, 1, 3, 5, 7]))); // [1, 2, 3, 4, 5, 6, 7]`,
          tests: [
            { input: "inorder(null)", expected: "[]" },
            { input: "inorder(tree([1]))", expected: "[1]" },
            {
              input: "preorder(tree([4,2,6,1,3,5,7]))",
              expected: "[4,2,1,3,6,5,7]",
            },
            {
              input: "inorder(tree([4,2,6,1,3,5,7]))",
              expected: "[1,2,3,4,5,6,7]",
            },
            {
              input: "postorder(tree([4,2,6,1,3,5,7]))",
              expected: "[1,3,2,5,7,6,4]",
            },
            {
              input: "preorder(tree([1,2,null,3]))",
              expected: "[1,2,3]",
            },
            {
              input: "inorder(tree([1,2,null,3]))",
              expected: "[3,2,1]",
            },
            {
              input: "postorder(tree([1,2,null,3]))",
              expected: "[3,2,1]",
            },
          ],
        },
        {
          kind: "your_turn",
          prompt:
            "Pre-order plus in-order reconstructs a binary tree uniquely, but pre-order plus post-order does not. Explain why, using a node with exactly one child as the counterexample.",
        },
        {
          kind: "recap",
          points: [
            "Pre/in/post-order differ only in when the root is emitted: before, between, or after the two subtrees.",
            "In-order emits sorted values only when the tree is a BST; the induction proof is the concatenation of left, root, right.",
            "Depth-first space is O(h); level order uses a queue and costs O(w), which can be n/2 on a perfect tree.",
            "Pre-order copies, post-order aggregates, in-order sorts; picking the wrong one is a semantic bug, not a style choice.",
          ],
        },
      ],
      sources: [
        {
          label: "VisuAlgo — Binary Search Tree",
          url: "https://visualgo.net/en/bst",
        },
        {
          label: "Princeton Algorithms, 3.2 — Binary Search Trees",
          url: "https://algs4.cs.princeton.edu/32bst/",
        },
      ],
      attribution:
        "Synthesis of VisuAlgo's BST visualisation and Princeton's 3.2 material on tree traversal and reconstruction.",
    },
    {
      slug: "height-and-diameter",
      title: "Height & diameter",
      sections: [
        {
          kind: "scenario",
          title: "The problem",
          body: `
            <p>An org chart is a binary tree of reporting lines. The height answers "how many levels of management are there?" — a chain of six managers is a warning sign. The diameter answers a different question: "what is the longest reporting chain between any two employees?" That path may not pass through the CEO, because two deep branches can hang off a middle manager.</p>
            <p>Both are computed from the same post-order walk, but the naive implementations differ by a factor of <code>n</code>. Calling a height function at every node to find the diameter is <code>O(n²)</code> on a skewed tree. Returning the height from a single post-order walk and updating a running best gives both answers in <code>O(n)</code>. That pattern — return one value, update another — is the reusable idea.</p>
          `,
        },
        {
          kind: "concept",
          title: "Height: definition and recurrence",
          body: `
            <p>With the node-counting convention, the height of a null subtree is 0 and the height of a node is <code>1 + max(height(left), height(right))</code>. A leaf has height 1. With the edge-counting convention, null is −1 and a leaf is 0. Pick one, write it at the top of the function, and never mix it with a diameter measured in the other convention.</p>
            <p>Trace the tree <code>1(2(4, 5), 3)</code>. Node 4 is a leaf, height 1. Node 5 is a leaf, height 1. Node 2 has children of height 1 and 1, so its height is 2. Node 3 is a leaf, height 1. The root has children of height 2 and 1, so its height is 3. The recurrence visits every node once and does constant work per node, so time is <code>O(n)</code> and stack space is <code>O(h)</code>.</p>
            <p>On a perfect tree the height is <code>log₂(n + 1)</code>, which is why a height check is also a balance check: if the height is much larger than the logarithm, the tree is degenerate. An AVL tree enforces that the two child heights differ by at most one at every node; a red-black tree enforces a weaker colour invariant that still bounds the height at <code>2 log₂(n + 1)</code>.</p>
          `,
        },
        {
          kind: "concept",
          title: "Diameter: the best path through some node",
          body: `
            <p>The diameter is the number of edges on the longest path between any two nodes. Every path has a highest node — the one closest to the root — and the path is made of a downward path into the left subtree, the node itself, and a downward path into the right subtree. So the best path through a node has length <code>leftHeight + rightHeight</code> (in edges), and the diameter is the maximum of that expression over all nodes.</p>
            <p>Trace <code>1(2(4, 5), 3)</code>. At node 4: 0 + 0 = 0. At node 5: 0. At node 2: left height 1, right height 1, so 2. At node 3: 0. At the root: left height 2, right height 1, so 3. The diameter is 3, the path 4 → 2 → 1 → 3 (or 5 → 2 → 1 → 3).</p>
            <p>Now consider a tree where the diameter misses the root: root 1 with a left child 2, and 2 has a long chain of descendants while the root's right side is a single leaf. The best path lies entirely inside the left subtree, and a function that only checks the root returns the wrong answer. Taking the maximum over <em>every</em> node is what makes the definition correct, and the post-order walk visits every node anyway.</p>
          `,
        },
        {
          kind: "concept",
          title: "One pass instead of two",
          body: `
            <p>The efficient version returns the height of the subtree and updates a running diameter. At each node, recurse left and right to get <code>lh</code> and <code>rh</code>, update <code>best = max(best, lh + rh)</code>, and return <code>1 + max(lh, rh)</code>. The return value is what the parent needs; the update is the answer the caller wants. The two are different quantities, which is exactly why a single traversal can compute both.</p>
            <p>Complexity: every node is entered once, and each entry does constant work plus two recursive calls, so <code>O(n)</code> time. The stack is <code>O(h)</code>, the same as a plain height computation. The naive version calls <code>height</code> at every node; on a balanced tree that is <code>O(n log n)</code>, and on a skewed tree it is <code>O(n²)</code>, because each of the <code>n</code> calls walks a chain of average length <code>n/2</code>.</p>
            <p>This "return the child answer, update the global answer" shape recurs in tree DP: maximum path sum, longest univalue path, and balanced-tree checks all use it. Recognising it is more valuable than memorising the diameter code.</p>
          `,
        },
        {
          kind: "concept",
          title: "Where it breaks",
          body: `
            <p>The first bug is a global <code>best</code> that is not reset between calls. In a long-running process, the second call returns the maximum of the first tree and the second, which is silently wrong. Either make <code>best</code> local to the call and return it, or reset it explicitly at the entry point.</p>
            <p>The second is a convention mismatch. Height in nodes and diameter in edges are both defensible, but <code>leftHeight + rightHeight</code> gives the diameter in edges when heights are in nodes. If the expected answer counts nodes on the path, add one. The sample tree's diameter is 3 edges and 4 nodes; both are "3" or "4" depending on the convention, and the tests must pin one.</p>
            <p>The third is recursion depth. A skewed tree of 100,000 nodes overflows the call stack, so a production height function on untrusted input needs an explicit stack or a depth limit. The fourth is the single-node case: its diameter is 0 edges, not 1, and a base case that returns 1 makes every answer one too large.</p>
          `,
        },
        {
          kind: "visual",
          title: "Height and diameter in one pass",
          frames: [
            {
              id: "f1",
              kind: "tree",
              caption:
                "Height: height(node) = 1 + max(height(left), height(right)), with the empty subtree as the base case. Trace 1(2(4,5),3): the root's height is 2, time O(n), stack O(h).",
              state: {
                kind: "tree",
                nodes: [
                  { id: "n1", value: 1, left: "n2", right: "n5" },
                  { id: "n2", value: 2, left: "n3", right: "n4" },
                  { id: "n3", value: 4 },
                  { id: "n4", value: 5 },
                  { id: "n5", value: 3 },
                ],
                root: "n1",
              },
            },
            {
              id: "f2",
              kind: "tree",
              caption:
                "Diameter: the best path through a node is leftHeight + rightHeight, and the diameter is the max over all nodes. The naive version recomputes height at every node; one post-order pass computes both in O(n).",
              state: {
                kind: "tree",
                nodes: [
                  { id: "n1", value: 1, left: "n2", right: "n5" },
                  { id: "n2", value: 2, left: "n3", right: "n4" },
                  { id: "n3", value: 4 },
                  { id: "n4", value: 5 },
                  { id: "n5", value: 3 },
                ],
                root: "n1",
              },
            },
            {
              id: "f3",
              kind: "tree",
              caption:
                "One pass: return the subtree height for the parent and update a running best for the answer. Return value to the parent, update to the caller — the same traversal computes both.",
              state: {
                kind: "tree",
                nodes: [
                  { id: "n1", value: 1, left: "n2", right: "n5" },
                  { id: "n2", value: 2, left: "n3", right: "n4" },
                  { id: "n3", value: 4 },
                  { id: "n4", value: 5 },
                  { id: "n5", value: 3 },
                ],
                root: "n1",
              },
            },
          ],
        },
        {
          kind: "code",
          title: "Height and diameter in one pass",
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

function height(root) {
  // TODO: 1 + max(left, right), null = 0.
  return 0;
}

function diameter(root) {
  // TODO: longest path in edges, in one post-order pass.
  return 0;
}

const root = tree([1, 2, 3, 4, 5]);
console.log(height(root), diameter(root));`,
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

function height(root) {
  if (!root) return 0;
  return 1 + Math.max(height(root.left), height(root.right));
}

function diameter(root) {
  let best = 0;
  function walk(node) {
    if (!node) return 0;
    const lh = walk(node.left);
    const rh = walk(node.right);
    best = Math.max(best, lh + rh);
    return 1 + Math.max(lh, rh);
  }
  walk(root);
  return best;
}

const root = tree([1, 2, 3, 4, 5]);
console.log(height(root), diameter(root)); // 3 3`,
          tests: [
            { input: "height(null)", expected: "0" },
            { input: "height(tree([1]))", expected: "1" },
            { input: "height(tree([1,2,3,4,5]))", expected: "3" },
            { input: "height(tree([1,2,null,3]))", expected: "3" },
            { input: "diameter(null)", expected: "0" },
            { input: "diameter(tree([1]))", expected: "0" },
            { input: "diameter(tree([1,2,3,4,5]))", expected: "3" },
            { input: "diameter(tree([1,2,3]))", expected: "2" },
            { input: "diameter(tree([1,2,null,3]))", expected: "2" },
            {
              input: "diameter(tree([1,2,3,4,5,6,7]))",
              expected: "4",
            },
          ],
        },
        {
          kind: "your_turn",
          prompt:
            "The efficient diameter returns a height and updates a separate best. Explain why calling `height` at every node is O(n²) on a skewed tree, and what invariant makes the one-pass version correct.",
        },
        {
          kind: "recap",
          points: [
            "Height is 1 + max(child heights), null is 0; diameter is the maximum leftHeight + rightHeight over every node, in edges.",
            "The diameter need not pass through the root, so it must be maximised at every node, not just the top.",
            "A post-order walk returns height and updates best, giving O(n) time and O(h) stack; the naive version is O(n²) on a skewed tree.",
            "Reset the running best per call, pin the height/diameter convention, and expect stack overflow on deep skewed input.",
          ],
        },
      ],
      sources: [
        {
          label: "Princeton Algorithms, 3.2 — Binary Search Trees",
          url: "https://algs4.cs.princeton.edu/32bst/",
        },
        {
          label: "GeeksforGeeks — Diameter of a Binary Tree",
          url: "https://www.geeksforgeeks.org/diameter-of-a-binary-tree/",
        },
      ],
      attribution:
        "Synthesis of Princeton's 3.2 material on height and tree shape and GeeksforGeeks' diameter walkthrough, with the one-pass invariant derived here.",
    },
  ],
  task: {
    brief:
      "In-order traversal must push the root value between the left and right recursive calls. The start code pushes before recursing left (that is pre-order). Fix the order.",
    startState: {
      data: { order: "root-left-right" },
      completedSteps: [],
      criteriaMet: [],
      attempts: 0,
      revealed: [],
      updatedAt: new Date().toISOString(),
    },
    solutionState: {
      data: { order: "left-root-right" },
      completedSteps: ["fix-order"],
      criteriaMet: ["inorder-correct"],
      attempts: 1,
      revealed: [],
      updatedAt: new Date().toISOString(),
    },
    steps: [
      {
        id: "fix-order",
        title: "Left, root, right",
        brief: "Recurse left first, then push root.val, then recurse right.",
        hint: "In-order = left, root, right. Pre-order = root, left, right.",
        reveal: "inorder(root.left); out.push(root.val); inorder(root.right);",
        check: (s) => {
          const d = s.data as { order: string };
          return {
            passed: d.order === "left-root-right",
            progress: d.order === "left-root-right" ? "1/1" : "0/1",
          };
        },
      },
    ],
    passCriteria: [
      {
        id: "inorder-correct",
        label: "traversal order is left, root, right",
        required: true,
        assert: (s) => {
          const d = s.data as { order: string };
          return d.order === "left-root-right";
        },
        explain:
          "In-order must visit left before root to yield sorted order on a BST.",
      },
    ],
  },
  interviewByte: {
    shape: "What does in-order traversal yield on a BST?",
    strongAnswer:
      "The values in sorted (ascending) order. State the three traversals and their use cases.",
    trap: "Confusing pre-order and in-order, or claiming level order is recursive.",
  },
  recap: [
    "Node = value + left + right.",
    "In-order: left, root, right (sorted on BST).",
    "Height O(n); diameter = max(leftH + rightH).",
  ],
  attribution:
    "Synthesis of Open Data Structures ch. 6, Princeton 3.2, VisuAlgo and GeeksforGeeks.",
};
