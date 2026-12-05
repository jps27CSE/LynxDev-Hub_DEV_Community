import type { DsaModule } from "../types";

export const triesModule: DsaModule = {
  slug: "tries",
  order: 17,
  part: 3,
  partTitle: "Advanced",
  title: "Tries",
  description: "Trie node, insert/search/prefix, word search.",
  kind: "lesson",
  story:
    "A trie (prefix tree) makes prefix search O(L) where L is the word length. It is the engine behind autocomplete and spell-check.",
  chapters: [
    { slug: "trie-basics", title: "Trie basics", lessonSlug: "trie-basics" },
    {
      slug: "trie-problems",
      title: "Trie problems",
      lessonSlug: "trie-problems",
    },
  ],
  lessons: [
    {
      slug: "trie-basics",
      title: "Trie basics",
      sections: [
        {
          kind: "scenario",
          title: "The problem",
          body: `
            <p>A marketplace search box holds 200,000 product names and must answer two questions on every keystroke: is this exact string a product, and which products start with what has been typed so far. A hash set answers the first in near-constant time. It cannot answer the second without scanning every key, because a hash destroys the order that makes prefixes adjacent.</p>
            <p>A trie keeps that order. Each node represents a prefix, each edge a character, and the path from the root spells the prefix. Exact search and prefix search become the same walk with a different final check, and the cost depends on the length of the query rather than the number of stored words. This lesson builds the structure, compares its node layouts, and shows the operations that fall out of the shape.</p>
          `,
        },
        {
          kind: "concept",
          title: "The node, and the walk",
          body: `
            <p>A node holds a map from character to child node and a boolean marking whether a word ends there. The root is the empty prefix. Inserting <code>"apple"</code> walks <code>a</code>, <code>p</code>, <code>p</code>, <code>l</code>, <code>e</code>, creating a child whenever the edge is missing, and sets <code>isEnd</code> on the final node. Inserting <code>"app"</code> afterwards follows the same first three edges and sets <code>isEnd</code> on the node that already exists; no new nodes are created.</p>
            <p>Search for <code>"apple"</code> walks the same five edges and returns <code>isEnd</code>. Search for <code>"app"</code> walks three edges and returns true only because the second insert marked that node. Search for <code>"ap"</code> walks two edges and returns false even though the path exists — the node is a prefix, not a word. <code>startsWith("ap")</code> returns true because it stops after the walk without consulting <code>isEnd</code>. That one boolean is the difference between the two queries.</p>
            <p>Insert <code>"apply"</code> and the shared prefix <code>"appl"</code> is not duplicated; only the final <code>y</code> edge and node are added. This sharing is the structure's entire advantage: the number of nodes is bounded by the total number of distinct prefixes. Two words that share a prefix share every node along it, so the structure stores the dictionary's prefixes once instead of spelling each word from the root again.</p>
            <p>The root has no character label. Some implementations store the character on the child instead of as the map key; both work, but the map-key version makes the walk a single lookup per step, while the label-on-child version requires scanning children to find a match.</p>
          `,
        },
        {
          kind: "concept",
          title: "Three node layouts and what they cost",
          body: `
            <p>The children can be an array of size <code>R</code>, a hash map, or a sorted array with binary search. An array gives <code>O(1)</code> child lookup and uses <code>R</code> slots per node whether or not they are used. For lowercase English, <code>R = 26</code>; for Unicode, <code>R</code> is over a million and the array is impossible. A map uses one entry per existing edge, so its memory scales with the edges actually present, at the cost of hashing each character. A sorted array uses one slot per edge and <code>O(log R)</code> lookup, which is fine when <code>R</code> is small and the alphabet is fixed.</p>
            <p>The space difference is not constant-factor. An array node for 26 letters allocates 26 pointers even if the node has one child. A map node allocates only that one entry, plus the map's own overhead. For a sparse trie the map wins on memory; for a dense trie near the root the array wins on speed. Neither dominates, and the right answer depends on the alphabet and the branching factor — which is why implementations expose the choice rather than hardcoding one.</p>
            <p>In JavaScript, an object literal and a <code>Map</code> are both hash-based. A plain object's keys are strings and it inherits from <code>Object.prototype</code>; <code>Object.create(null)</code> removes the inherited keys and the associated lookup surprises. A <code>Map</code> avoids the prototype entirely and preserves insertion order, which makes lexicographic traversal depend on insertion rather than sorting. For a trie, single-character keys mean prototype collisions are not reachable through normal words, but <code>Object.create(null)</code> costs nothing and removes the question.</p>
            <p>Compression is the next step. A radix tree collapses chains of single-child nodes into one edge labelled with a substring, which reduces node count and improves cache behaviour. A ternary search trie stores one character per node with three children (less, equal, greater) and trades <code>O(L)</code> lookup for <code>O(L + log R)</code> and lower memory. Both are standard; both change the node shape, not the interface.</p>
          `,
        },
        {
          kind: "concept",
          title: "What the shape gives you for free",
          body: `
            <p>Counting words with a given prefix is a subtree count. Store an integer on each node, incremented on every insert that passes through it; then <code>countPrefix(p)</code> walks to the prefix node and returns its count. Without the counter, the same answer needs a full traversal of the subtree, which is linear in the number of matching words.</p>
            <p>Lexicographic enumeration is a depth-first walk, visiting children in character order and emitting a word whenever <code>isEnd</code> is true. With an unordered map the children must be sorted first, or the output order is insertion order. For autocomplete, the walk can stop after <code>k</code> results, which makes the cost proportional to the output rather than the dictionary.</p>
            <p>Longest common prefix of a set of words is the deepest node with more than one child along the first word's path. Deletion walks to the word, clears <code>isEnd</code>, and then prunes upward while a node has no children and is not itself a word. Forgetting the prune leaks nodes; pruning a node that is still a prefix of another word breaks search.</p>
            <p>Wildcard search — a pattern with <code>.</code> matching any character — is a DFS that branches over every child at a dot and follows the single child elsewhere. The cost is <code>O(R^dots · L)</code> in the worst case, which is why patterns with many wildcards are expensive even though exact search is linear.</p>
          `,
        },
        {
          kind: "concept",
          title: "What it costs, and where it breaks",
          body: `
            <p>Insert, search and prefix search are <code>O(L)</code> time, where <code>L</code> is the query length, independent of the number of words. Space is <code>O(total distinct prefix characters)</code> nodes, each holding a child container; with array nodes the constant is <code>R</code> pointers per node, with map nodes it is one entry per edge.</p>
            <p>The first failure is forgetting <code>isEnd</code>, which makes every prefix a word. The second is checking <code>isEnd</code> during a prefix search, which makes <code>startsWith</code> behave like <code>search</code>. The third is an empty string: inserting it marks the root as a word, and searching for it returns true, which may or may not be the contract. Decide and test it.</p>
            <p>The fourth is Unicode. JavaScript's <code>for...of</code> over a string iterates code points, but <code>word[i]</code> indexes UTF-16 code units, so an emoji becomes two "characters" if the code uses indexing. Pick one unit — code point or code unit — and use it consistently in insert, search and length accounting, or the trie stores a word it cannot find.</p>
            <p>The fifth is memory: an array node allocates <code>R</code> slots whether or not they are used, so the layout multiplies the node count by 26 for lowercase English even when the average branching is 2 or 3. The sixth is recursion in the traversal: a path of 10,000 characters overflows the stack, so substring-heavy tries need an explicit stack. The seventh is mutation during traversal — pruning a node while enumerating its parent's children invalidates the iterator.</p>
          `,
        },
        {
          kind: "visual",
          title: "The trie walk",
          frames: [
            {
              id: "f1",
              kind: "tree",
              caption:
                "Insert 'apple': root to a, p, p, l, e — each edge adds one character and the last node is the word.",
              state: {
                kind: "tree",
                nodes: [
                  { id: "n0", value: "" },
                  { id: "n1", value: "a", right: "n2" },
                  { id: "n2", value: "p", right: "n3" },
                  { id: "n3", value: "p", right: "n4" },
                  { id: "n4", value: "l", right: "n5" },
                  { id: "n5", value: "e" },
                ],
                root: "n0",
              },
            },
            {
              id: "f2",
              kind: "tree",
              caption:
                "Search 'ap': walk to the node, then stop; because no word ends there, 'ap' is a prefix and not a word.",
              state: {
                kind: "tree",
                nodes: [
                  { id: "n0", value: "" },
                  { id: "n1", value: "a", right: "n2" },
                  { id: "n2", value: "p", right: "n3" },
                  { id: "n3", value: "p", right: "n4" },
                  { id: "n4", value: "l", right: "n5" },
                  { id: "n5", value: "e" },
                ],
                root: "n0",
                highlight: ["n2"],
              },
            },
          ],
        },
        {
          kind: "code",
          title: "Insert, search, prefix, and prefix count",
          language: "javascript",
          starter: `class TrieNode {
  constructor() {
    this.children = Object.create(null);
    this.isEnd = false;
    this.count = 0;
  }
}

class Trie {
  constructor() {
    this.root = new TrieNode();
  }
  insert(word) {}
  search(word) {
    return false;
  }
  startsWith(prefix) {
    return false;
  }
  countPrefix(prefix) {
    return 0;
  }
}

const t = new Trie();
t.insert("apple");
t.insert("app");
console.log(t.search("app"), t.startsWith("app"), t.countPrefix("ap"));`,
          solution: `class TrieNode {
  constructor() {
    this.children = Object.create(null);
    this.isEnd = false;
    this.count = 0;
  }
}

class Trie {
  constructor() {
    this.root = new TrieNode();
  }
  insert(word) {
    let node = this.root;
    node.count += 1;
    for (const character of word) {
      if (!node.children[character]) {
        node.children[character] = new TrieNode();
      }
      node = node.children[character];
      node.count += 1;
    }
    node.isEnd = true;
  }
  walk(text) {
    let node = this.root;
    for (const character of text) {
      node = node.children[character];
      if (!node) return null;
    }
    return node;
  }
  search(word) {
    const node = this.walk(word);
    return node !== null && node.isEnd;
  }
  startsWith(prefix) {
    return this.walk(prefix) !== null;
  }
  countPrefix(prefix) {
    const node = this.walk(prefix);
    return node === null ? 0 : node.count;
  }
}

const t = new Trie();
t.insert("apple");
t.insert("app");
console.log(t.search("app"), t.startsWith("app"), t.countPrefix("ap")); // true true 2`,
          tests: [
            {
              input: "const t=new Trie(); t.insert('apple'); t.search('apple')",
              expected: "true",
            },
            {
              input: "const t=new Trie(); t.insert('apple'); t.search('app')",
              expected: "false",
            },
            {
              input:
                "const t=new Trie(); t.insert('apple'); t.startsWith('app')",
              expected: "true",
            },
            {
              input:
                "const t=new Trie(); t.insert('apple'); t.insert('app'); t.search('app')",
              expected: "true",
            },
            {
              input:
                "const t=new Trie(); t.insert('apple'); t.insert('app'); t.countPrefix('app')",
              expected: "2",
            },
            {
              input:
                "const t=new Trie(); t.insert('apple'); t.countPrefix('ap')",
              expected: "1",
            },
            {
              input:
                "const t=new Trie(); t.insert('apple'); t.countPrefix('x')",
              expected: "0",
            },
            {
              input:
                "const t=new Trie(); t.insert('a'); t.insert('ab'); t.countPrefix('a')",
              expected: "2",
            },
            {
              input:
                "const t=new Trie(); t.insert('a'); t.insert('b'); t.startsWith('')",
              expected: "true",
            },
            {
              input:
                "const t=new Trie(); t.insert('a'); t.insert('b'); t.countPrefix('')",
              expected: "2",
            },
            {
              input: "const t=new Trie(); t.insert('a'); t.search('b')",
              expected: "false",
            },
            {
              input:
                "const t=new Trie(); t.insert('app'); t.insert('apple'); t.startsWith('applex')",
              expected: "false",
            },
          ],
        },
        {
          kind: "your_turn",
          prompt:
            "Explain why `search('app')` returns false after inserting only `'apple'` while `startsWith('app')` returns true. Then say which node layout you would choose for a trie over the 26 lowercase letters with average branching 3, and why.",
        },
        {
          kind: "recap",
          points: [
            "A trie stores prefixes as paths; each node has a child map and an end-of-word flag.",
            "Insert, search and prefix search are O(L) in the query length, not the dictionary size.",
            "Array nodes trade memory for lookup speed; map nodes trade speed for memory.",
            "Prefix counts, lexicographic enumeration and wildcard search all fall out of the subtree walk.",
          ],
        },
      ],
      sources: [
        {
          label: "Princeton — 5.2 Tries",
          url: "https://algs4.cs.princeton.edu/52trie/",
        },
        {
          label: "Tech Interview Handbook — Trie",
          url: "https://www.techinterviewhandbook.org/algorithms/trie/",
        },
      ],
      attribution:
        "Synthesis of Princeton's 5.2 trie notes and the Tech Interview Handbook's trie guide, with the node-layout comparison and the prefix-count invariant written here.",
    },
    {
      slug: "trie-problems",
      title: "Trie problems",
      sections: [
        {
          kind: "scenario",
          title: "The problem",
          body: `
            <p>A word-game server holds a board of letters and a dictionary of valid words. It must report every dictionary word that can be traced through adjacent cells without reusing a cell. A second feature implements a search box that accepts <code>.</code> as a wildcard, so <code>c.t</code> matches <code>cat</code>, <code>cot</code> and <code>cut</code>.</p>
            <p>Both problems are prefix searches over a branching space. A naive board search runs a separate DFS for every dictionary word, repeating the same prefixes thousands of times. Building one trie of the dictionary turns those repetitions into a single shared walk. The wildcard search is the same trie with a branch at every dot. The structure is identical to the previous lesson; the work is in how the DFS uses it.</p>
          `,
        },
        {
          kind: "concept",
          title: "Word Search II: one trie, one board DFS",
          body: `
            <p>Insert every dictionary word into a trie, storing the word itself on the terminal node. Then start a DFS from every board cell, carrying the current trie node. At each step, look up the cell's character in the current node's children; if there is no edge, stop — no word with that prefix exists. If the edge exists, move to the child, record the word if the child is terminal, then recurse into the four neighbours with that child.</p>
            <p>Trace a 2 × 2 board <code>[["a","b"],["c","d"]]</code> with words <code>["ab", "ac", "cd"]</code>. From <code>a</code>, the trie has an <code>a</code> edge. Right to <code>b</code> follows the <code>ab</code> path and records <code>"ab"</code>. Down to <code>c</code> follows <code>ac</code> and records <code>"ac"</code>. From <code>c</code>, right to <code>d</code> records <code>"cd"</code>. No other path matches, and no word is visited twice.</p>
            <p>Two details make it correct. First, the board cell must be marked before recursing and unmarked after, or the same cell is reused along a path. Second, a found word must be cleared from its terminal node; otherwise a board containing the same word in several places reports duplicates. Clearing the word is cheaper than a result set and needs no extra structure.</p>
            <p>Pruning is optional but decisive for speed: after recording a word, if the terminal node has no children, remove it from its parent. A later DFS that reaches the same prefix stops one step earlier. The trie is mutated during the search, so the removal must be safe against the parent's iteration — it is, because the parent edge is already resolved before the child recurses.</p>
          `,
        },
        {
          kind: "concept",
          title: "Wildcards and autocomplete",
          body: `
            <p>Wildcard search replaces one lookup with a loop. At a <code>.</code>, recurse into every child of the current node; at a literal, follow the single matching edge. A pattern of length <code>L</code> with <code>k</code> dots costs <code>O(R^k · L)</code> in the worst case, because every dot multiplies the branching. The trie still prunes: a branch that runs out of pattern or children stops immediately.</p>
            <p>Autocomplete ranks suggestions rather than enumerating them. Two designs are common. The first stores a list of the top <code>k</code> words at every node, built during insert or in a post-processing pass; a query walks to the prefix node and returns its list in <code>O(L)</code>, at the cost of <code>O(k)</code> memory per node. The second walks the subtree and keeps a heap of size <code>k</code>, costing <code>O(matches · log k)</code> per query and no extra memory. The first is faster for read-heavy products, the second for a dictionary that changes often.</p>
            <p>Spell-check is a third variant: walk the pattern while allowing one edit, carrying (node, edits used). At each step, consume a character, skip a character, insert a character, or substitute one, and stop when edits exceed the budget. The trie bounds the search to prefixes that exist, which is why it beats running edit distance against every word.</p>
            <p>The common thread is that the trie supplies the candidate set. The algorithm around it — DFS, branch, heap, edit budget — decides the cost. Recognising that split is the interview skill: build the prefix structure, then spend the complexity budget on the search policy.</p>
          `,
        },
        {
          kind: "concept",
          title: "What it costs, and where it breaks",
          body: `
            <p>Word Search II: building the trie is <code>O(C)</code> for <code>C</code> total dictionary characters. The board DFS visits each cell and explores at most <code>4·3^(L-1)</code> paths of length <code>L</code> — four first moves, then three, because the cell just left cannot be re-entered — so the worst case is <code>O(M·N·4·3^(L-1))</code>. The loose bound <code>O(M·N·4^L)</code> is what most analyses quote; the trie prunes both in practice. Wildcard search is <code>O(R^k · L)</code> for <code>k</code> dots. Autocomplete with stored lists is <code>O(L + k)</code> per query.</p>
            <p>The first failure is not marking visited cells, which lets a path reuse a letter and fabricates words. The second is marking but not unmarking, which makes later paths miss valid cells. The third is not clearing a found word, which duplicates results when the same word appears more than once on the board.</p>
            <p>The fourth is pruning a node that is still a prefix of a longer word. Remove only leaves, and only after their word has been recorded. The fifth is recursion depth on a long path; a 10,000-cell snake overflows the stack, so the iterative form is safer at that size. The sixth is the board's shape: an empty board, a ragged board, or a one-row board all need the bounds check to run before the index.</p>
            <p>The seventh is assuming the output order. DFS order depends on the board and the child iteration order, so tests should sort the result or compare sets. The eighth is a dictionary word longer than the board has cells, which can never match; the trie walk terminates when the DFS cannot extend, but the word remains in the trie unless the build filters it.</p>
          `,
        },
        {
          kind: "visual",
          title: "One trie, one board search",
          frames: [
            {
              id: "f1",
              kind: "tree",
              caption:
                "Insert ['ball', 'area'] into the trie: the root fans out to b and a, and every word is a path from there.",
              state: {
                kind: "tree",
                nodes: [
                  { id: "n0", value: "" },
                  { id: "n1", value: "b", right: "n2" },
                  { id: "n2", value: "a", right: "n3" },
                  { id: "n3", value: "l", right: "n4" },
                  { id: "n4", value: "l" },
                  { id: "n5", value: "a", right: "n6" },
                  { id: "n6", value: "r", right: "n7" },
                  { id: "n7", value: "e", right: "n8" },
                  { id: "n8", value: "a" },
                ],
                root: "n0",
              },
            },
            {
              id: "f2",
              kind: "tree",
              caption:
                "Word Search II runs one board DFS over this trie; the first hit wins and the trie serves many words from one structure.",
              state: {
                kind: "tree",
                nodes: [
                  { id: "n0", value: "", left: "n1", right: "n5" },
                  { id: "n1", value: "b", right: "n2" },
                  { id: "n2", value: "a", right: "n3" },
                  { id: "n3", value: "l", right: "n4" },
                  { id: "n4", value: "l" },
                  { id: "n5", value: "a", right: "n6" },
                  { id: "n6", value: "r", right: "n7" },
                  { id: "n7", value: "e", right: "n8" },
                  { id: "n8", value: "a" },
                ],
                root: "n0",
                highlight: ["n4"],
              },
            },
          ],
        },
        {
          kind: "code",
          title: "Word Search II",
          language: "javascript",
          starter: `function findWords(board, words) {
  // TODO: build a trie of words, DFS each cell, clear words when found.
  return [];
}

console.log(
  findWords(
    [["o", "a", "a", "n"], ["e", "t", "a", "e"], ["i", "h", "k", "r"], ["i", "f", "l", "v"]],
    ["oath", "pea", "eat", "rain"],
  ),
);`,
          solution: `function makeNode() {
  return { children: Object.create(null), word: null };
}

function findWords(board, words) {
  const root = makeNode();
  for (const word of words) {
    let node = root;
    for (const character of word) {
      if (!node.children[character]) {
        node.children[character] = makeNode();
      }
      node = node.children[character];
    }
    node.word = word;
  }

  const rows = board.length;
  const cols = rows === 0 ? 0 : board[0].length;
  const found = [];

  function dfs(row, col, node) {
    if (row < 0 || row >= rows || col < 0 || col >= cols) return;
    const character = board[row][col];
    if (character === "#") return;
    const next = node.children[character];
    if (!next) return;

    if (next.word !== null) {
      found.push(next.word);
      next.word = null;
    }

    board[row][col] = "#";
    dfs(row + 1, col, next);
    dfs(row - 1, col, next);
    dfs(row, col + 1, next);
    dfs(row, col - 1, next);
    board[row][col] = character;
  }

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      dfs(row, col, root);
    }
  }

  return found.sort();
}

console.log(
  findWords(
    [["o", "a", "a", "n"], ["e", "t", "a", "e"], ["i", "h", "k", "r"], ["i", "f", "l", "v"]],
    ["oath", "pea", "eat", "rain"],
  ),
); // ["eat","oath"]`,
          tests: [
            {
              input:
                "findWords([['o','a','a','n'],['e','t','a','e'],['i','h','k','r'],['i','f','l','v']], ['oath','pea','eat','rain'])",
              expected: '["eat","oath"]',
            },
            {
              input: "findWords([['a','b'],['c','d']], ['ab','ac','cd'])",
              expected: '["ab","ac","cd"]',
            },
            {
              input: "findWords([['a','b'],['c','d']], ['abd','acd'])",
              expected: '["abd","acd"]',
            },
            { input: "findWords([['a']], ['a'])", expected: '["a"]' },
            { input: "findWords([['a']], ['b'])", expected: "[]" },
            { input: "findWords([['a','a']], ['a'])", expected: '["a"]' },
            { input: "findWords([], ['a'])", expected: "[]" },
            {
              input: "findWords([['a','b'],['c','d']], ['ab','abc'])",
              expected: '["ab"]',
            },
          ],
        },
        {
          kind: "your_turn",
          prompt:
            "Explain why the board DFS carries a trie node instead of a prefix string. Then say what breaks if found words are not cleared from their terminal nodes, and why pruning is only safe on leaves.",
        },
        {
          kind: "recap",
          points: [
            "Build one trie of the dictionary, then DFS the board carrying the current node.",
            "Mark cells before recursing and unmark after; clear a word once it is recorded.",
            "Wildcards branch over every child; autocomplete either stores top-k lists or walks the subtree.",
            "The trie prunes the search space; worst-case bounds still grow exponentially in word length.",
          ],
        },
      ],
      sources: [
        {
          label: "Princeton — 5.2 Tries",
          url: "https://algs4.cs.princeton.edu/52trie/",
        },
        {
          label: "GeeksforGeeks — Word Search II",
          url: "https://www.geeksforgeeks.org/dsa/word-search-ii/",
        },
      ],
      attribution:
        "Synthesis of Princeton's 5.2 trie notes and GeeksforGeeks' Word Search II walkthrough, with the board trace and pruning rules written here.",
    },
  ],
  interviewByte: {
    shape: "Implement a trie with insert, search, and startsWith.",
    strongAnswer:
      "Node with children map + isEnd. O(L) per operation. Explain space trade-off.",
    trap: "Using an array of size 26 (wastes space for unicode) or forgetting isEnd.",
  },
  recap: [
    "Trie: prefix tree, O(L) ops.",
    "Use for autocomplete, spell-check, word search.",
  ],
  attribution: "Synthesis of Striver's A2Z tries section.",
};
