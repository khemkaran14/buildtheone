import type { ContentInput } from './content-schema.js';

/**
 * Sample projects used to seed new workspaces and to preview templates.
 * They are marked as samples and must be reviewed by a human before publishing.
 */
export interface SeedProject { templateId: string; themeId: string; platform: string; content: ContentInput }

const tags = (...t: string[]) => ['#AIInterviewStack', ...t];

export const SEED_PROJECTS: SeedProject[] = [
  {
    templateId: 'comparison-2col', themeId: 'clean-white', platform: 'LinkedIn',
    content: {
      topic: 'Monolith vs Microservices', category: 'Software Architecture', contentType: 'comparison', difficulty: 'Intermediate',
      title: 'Monolith vs Microservices', subtitle: 'Two ways to structure a backend, and the trade-offs that actually matter.',
      comparison: { columns: [
        { name: 'Monolith', tagline: 'One deployable unit, one codebase', icon: 'box', points: ['Simple to build, test and deploy early on', 'In-process calls: fast and easy to debug', 'Single database keeps transactions simple', 'Scales as a whole, even if one module is hot', 'Large codebases slow teams down without clear modules'] },
        { name: 'Microservices', tagline: 'Independently deployable services', icon: 'boxes', points: ['Teams deploy and scale services independently', 'Failures can be isolated per service', 'Network calls add latency and partial failures', 'Data consistency needs sagas or eventual consistency', 'Requires mature CI/CD, observability and ownership'] },
      ] },
      keyTakeaways: ['Start with a well-modularised monolith; extract services when team or scaling boundaries are clear.', 'Microservices trade code complexity for operational complexity.'],
      hashtags: tags('#SystemDesign', '#Microservices', '#SoftwareArchitecture'),
      captions: { linkedin: 'Monolith or microservices? It is not a maturity ladder.\n\nA modular monolith gives you fast iteration and simple transactions. Microservices give independent deployment and scaling, at the cost of network failures, distributed data and heavier operations.\n\nWhich boundary made you split your first service?', instagram: 'Monolith vs Microservices 🧩\nSave this before your next system design interview.', x: 'Monolith vs microservices is a trade-off, not an upgrade path: simplicity and fast iteration vs independent deploys and scaling with more operational cost.' },
      altText: 'Two-column comparison of monolithic and microservice architectures listing strengths and trade-offs of each.',
    },
  },
  {
    templateId: 'comparison-3col', themeId: 'modern-saas', platform: 'LinkedIn',
    content: {
      topic: 'REST vs GraphQL vs gRPC', category: 'Backend Engineering', contentType: 'comparison', difficulty: 'Intermediate',
      title: 'REST vs GraphQL vs gRPC', subtitle: 'Choosing an API style for your clients and services.',
      comparison: {
        columns: [
          { name: 'REST', tagline: 'Resources over HTTP', icon: 'globe', points: ['Resource URLs + HTTP verbs', 'Native HTTP caching', 'Universal tooling and easy debugging', 'Can over- or under-fetch data'] },
          { name: 'GraphQL', tagline: 'Client-shaped queries', icon: 'braces', points: ['Single endpoint, typed schema', 'Clients request exactly the fields they need', 'Great for varied front-ends', 'Needs query cost limits and N+1 care'] },
          { name: 'gRPC', tagline: 'Contract-first RPC', icon: 'zap', points: ['Protocol Buffers over HTTP/2', 'Compact binary payloads, streaming', 'Generated clients in many languages', 'Browsers need gRPC-Web or a proxy'] },
        ],
        rows: [
          { criterion: 'Payload', values: ['JSON (usually)', 'JSON', 'Protobuf (binary)'] },
          { criterion: 'Transport', values: ['HTTP/1.1 or HTTP/2', 'HTTP (usually POST)', 'HTTP/2'] },
          { criterion: 'Caching', values: ['HTTP caching built in', 'Needs client/persisted queries', 'Application level'] },
          { criterion: 'Streaming', values: ['SSE / chunked', 'Subscriptions', 'Bi-directional streams'] },
          { criterion: 'Best fit', values: ['Public APIs', 'Product front-ends', 'Internal services'] },
        ],
      },
      keyTakeaways: ['Public API: REST. Many UIs with different data needs: GraphQL. Service-to-service with strict contracts: gRPC.'],
      hashtags: tags('#API', '#GraphQL', '#gRPC'),
      captions: { linkedin: 'REST, GraphQL and gRPC solve different problems.\n\nREST is simple and cache-friendly. GraphQL lets clients shape responses. gRPC gives fast, typed service-to-service calls.\n\nWhich one does your team use internally?' },
      altText: 'Three-column comparison of REST, GraphQL and gRPC.',
    },
  },
  {
    templateId: 'feature-matrix', themeId: 'enterprise-blue', platform: 'LinkedIn',
    content: {
      topic: 'Kafka vs RabbitMQ', category: 'Distributed Systems', contentType: 'comparison', difficulty: 'Advanced',
      title: 'Kafka vs RabbitMQ', subtitle: 'A distributed log and a message broker are built for different jobs.',
      comparison: {
        columns: [{ name: 'Apache Kafka', icon: 'waypoints', points: ['Distributed commit log'] }, { name: 'RabbitMQ', icon: 'inbox', points: ['Message broker'] }],
        rows: [
          { criterion: 'Model', values: ['Append-only partitioned log', 'Queues with exchanges and routing'] },
          { criterion: 'Consumption', values: ['Consumers pull and track offsets', 'Broker pushes; messages acked and removed'] },
          { criterion: 'Retention', values: ['Time/size based; replay supported', 'Removed after acknowledgement (classic queues)'] },
          { criterion: 'Ordering', values: ['Per partition', 'Per queue (single consumer)'] },
          { criterion: 'Routing', values: ['Topic + partition key', 'Direct, topic, fanout, headers'] },
          { criterion: 'Sweet spot', values: ['Event streaming, high throughput, replay', 'Task queues, flexible routing, RPC'] },
        ],
      },
      keyTakeaways: ['Need replayable event streams at scale: Kafka. Need flexible routing and per-message work queues: RabbitMQ.'],
      hashtags: tags('#Kafka', '#RabbitMQ', '#DistributedSystems'),
      captions: { linkedin: 'Kafka and RabbitMQ are both "messaging", but they are not interchangeable.\n\nKafka stores events in a partitioned log you can replay. RabbitMQ routes messages to queues and removes them once acknowledged.\n\nWhat are you using it for?' },
      altText: 'Feature matrix comparing Kafka and RabbitMQ across model, consumption, retention, ordering, routing and use cases.',
    },
  },
  {
    templateId: 'concept-breakdown', themeId: 'clean-white', platform: 'Instagram',
    content: {
      topic: 'CAP Theorem', category: 'Distributed Systems', contentType: 'infographic', difficulty: 'Intermediate',
      title: 'The CAP Theorem, Explained', subtitle: 'During a network partition, a distributed system must choose between consistency and availability.',
      sections: [
        { heading: 'Consistency (C)', body: 'Every read sees the most recent write or an error (linearizability).', icon: 'circle-check' },
        { heading: 'Availability (A)', body: 'Every request to a non-failing node gets a non-error response.', icon: 'activity' },
        { heading: 'Partition tolerance (P)', body: 'The system keeps working when messages between nodes are lost.', icon: 'network' },
        { heading: 'CP systems', body: 'Refuse or block some requests during a partition to stay consistent.', bullets: ['e.g. ZooKeeper, etcd'], icon: 'lock' },
        { heading: 'AP systems', body: 'Keep answering during a partition and reconcile later.', bullets: ['e.g. Cassandra, DynamoDB (default settings)'], icon: 'refresh' },
        { heading: 'Beyond CAP: PACELC', body: 'Else (no partition), trade latency against consistency.', icon: 'scale' },
      ],
      keyTakeaways: ['Partitions are not optional in real networks, so the real choice is C or A during a partition.', 'Many databases let you tune consistency per request.'],
      hashtags: tags('#CAPTheorem', '#SystemDesign', '#DistributedSystems'),
      captions: { instagram: 'CAP theorem in one image 🧠\nPartition happens → choose consistency or availability.\nSave for your system design prep!' },
      altText: 'Six cards explaining consistency, availability, partition tolerance, CP and AP systems, and PACELC.',
    },
  },
  {
    templateId: 'concept-breakdown', themeId: 'orange-cream', platform: 'LinkedIn',
    content: {
      topic: 'Redis Caching Strategies', category: 'Database Engineering', contentType: 'infographic', difficulty: 'Intermediate',
      title: 'Caching Strategies with Redis', subtitle: 'How reads and writes flow between your app, the cache and the database.',
      sections: [
        { heading: 'Cache-aside', body: 'App reads the cache; on a miss it loads from the DB and populates the cache.', icon: 'search' },
        { heading: 'Read-through', body: 'The cache layer loads missing data from the DB itself, transparent to the app.', icon: 'book' },
        { heading: 'Write-through', body: 'Writes go to the cache and the DB synchronously. Consistent, but slower writes.', icon: 'database' },
        { heading: 'Write-behind', body: 'Writes hit the cache and are flushed to the DB asynchronously. Fast, but data can be lost.', icon: 'timer' },
        { heading: 'TTL and eviction', body: 'Expire keys with TTLs and pick an eviction policy such as allkeys-lru.', icon: 'hourglass' },
        { heading: 'Avoid stampedes', body: 'Use locks, request coalescing or jittered TTLs so hot keys do not expire at once.', icon: 'shield' },
      ],
      keyTakeaways: ['Cache-aside is the most common pattern with Redis.', 'Decide how stale data may be before choosing a strategy.'],
      hashtags: tags('#Redis', '#Caching', '#Backend'),
      captions: { linkedin: 'Adding Redis is easy. Choosing how data flows through it is the real design decision.\n\nCache-aside, read-through, write-through or write-behind: each trades consistency, latency and complexity differently.\n\nWhich one runs in your production system?' },
      altText: 'Six cards describing cache-aside, read-through, write-through, write-behind, TTL and eviction, and cache stampede prevention.',
    },
  },
  {
    templateId: 'architecture-flow', themeId: 'premium-dark', platform: 'LinkedIn',
    content: {
      topic: 'MCP Architecture', category: 'MCP', contentType: 'architecture', difficulty: 'Intermediate',
      title: 'How the Model Context Protocol Works', subtitle: 'MCP standardises how AI applications connect to tools and data sources.',
      diagram: {
        direction: 'TB',
        nodes: [
          { id: 'user', label: 'User', kind: 'user' },
          { id: 'host', label: 'Host Application', kind: 'agent', description: 'IDE, chat app or agent' },
          { id: 'llm', label: 'LLM', kind: 'llm', description: 'Decides which tools to call' },
          { id: 'client', label: 'MCP Client', kind: 'mcp-client', description: 'One per server connection' },
          { id: 'server1', label: 'MCP Server: Files', kind: 'mcp-server', description: 'Resources and tools' },
          { id: 'server2', label: 'MCP Server: Database', kind: 'mcp-server', description: 'Tools and prompts' },
        ],
        edges: [
          { from: 'user', to: 'host', label: 'prompt' },
          { from: 'host', to: 'llm', label: 'context + tools' },
          { from: 'host', to: 'client' },
          { from: 'client', to: 'server1', label: 'JSON-RPC' },
          { from: 'client', to: 'server2', label: 'JSON-RPC' },
        ],
      },
      keyTakeaways: ['Servers expose tools, resources and prompts; hosts decide what the model can use.', 'Transports include stdio for local servers and Streamable HTTP for remote ones.'],
      hashtags: tags('#MCP', '#AIEngineering', '#AgenticAI'),
      captions: { linkedin: 'MCP in one diagram.\n\nThe host application runs MCP clients, each connected to an MCP server that exposes tools, resources and prompts over JSON-RPC. The model decides what to call; the host stays in control.\n\nWhat MCP server would you build first?' },
      altText: 'Architecture diagram: user to host application, which talks to the LLM and to MCP clients connected to file and database MCP servers over JSON-RPC.',
    },
  },
  {
    templateId: 'step-process', themeId: 'green-developer', platform: 'LinkedIn',
    content: {
      topic: 'CI/CD Pipeline', category: 'DevOps', contentType: 'workflow', difficulty: 'Beginner',
      title: 'Anatomy of a CI/CD Pipeline', subtitle: 'From commit to production, with a quality gate at every stage.',
      steps: [
        { title: 'Commit and push', description: 'A developer pushes to a branch and opens a pull request.' },
        { title: 'Build', description: 'Install dependencies, compile and package an immutable artifact or container image.' },
        { title: 'Test', description: 'Run unit, integration and static analysis checks. Fail fast on errors.' },
        { title: 'Security scan', description: 'Scan dependencies and images for known vulnerabilities and secrets.' },
        { title: 'Deploy to staging', description: 'Deploy the same artifact to a production-like environment and run smoke tests.' },
        { title: 'Release to production', description: 'Roll out gradually (canary or blue-green) with automated rollback.' },
        { title: 'Monitor', description: 'Watch metrics, logs and alerts; feed learnings back into the pipeline.' },
      ],
      keyTakeaways: ['Build once, deploy the same artifact everywhere.'],
      hashtags: tags('#CICD', '#DevOps'),
      captions: { linkedin: 'A good CI/CD pipeline is a series of fast, automated quality gates.\n\nBuild once, test early, scan for vulnerabilities and release gradually with a rollback plan.\n\nWhich stage is the slowest in your pipeline?' },
      altText: 'Seven-step vertical timeline of a CI/CD pipeline from commit to monitoring.',
    },
  },
  {
    templateId: 'code-explainer', themeId: 'premium-dark', platform: 'Instagram',
    content: {
      topic: 'JavaScript Event Loop', category: 'JavaScript', contentType: 'code-card', difficulty: 'Interview-focused',
      title: 'Predict the Output: The Event Loop', subtitle: 'Synchronous code, then microtasks, then the next macrotask.',
      codeSnippets: [{ language: 'javascript', code: "console.log('1: sync');\n\nsetTimeout(() => console.log('4: timeout'), 0);\n\nPromise.resolve().then(() => console.log('3: microtask'));\n\nconsole.log('2: sync');\n\n// Output: 1, 2, 3, 4", caption: 'Runs in Node.js and browsers' }],
      sections: [
        { heading: 'Call stack first', body: 'Both console.log calls run synchronously.' },
        { heading: 'Microtasks next', body: 'Promise callbacks run once the stack is empty.' },
        { heading: 'Then macrotasks', body: 'setTimeout callbacks wait for the next loop iteration, even with 0 ms.' },
      ],
      keyTakeaways: ['The microtask queue is drained completely before the next macrotask.'],
      hashtags: tags('#JavaScript', '#EventLoop', '#WebDev'),
      captions: { instagram: 'Can you predict the output? 🤔\nAnswer: 1, 2, 3, 4\nMicrotasks always run before the next macrotask.' },
      altText: 'Code snippet showing console.log, setTimeout and Promise ordering, with an explanation of the event loop.',
    },
  },
  {
    templateId: 'interview-qa', themeId: 'clean-white', platform: 'LinkedIn',
    content: {
      topic: 'Database Indexing', category: 'Database Engineering', contentType: 'interview-qa', difficulty: 'Interview-focused',
      title: 'Database Indexing', subtitle: 'A favourite backend interview question.',
      interviewQuestions: [{
        question: 'How does a B-tree index speed up queries, and when can an index hurt performance?',
        shortAnswer: 'A B-tree keeps keys sorted in a balanced tree, so lookups and range scans take O(log n) page reads instead of a full table scan. Each index adds write overhead and storage, so unused or low-selectivity indexes can hurt.',
        detailedAnswer: 'Every INSERT, UPDATE and DELETE must also maintain each affected index. Composite indexes follow the leftmost-prefix rule, and a covering index can answer a query without touching the table.',
        followUps: ['When would you choose a hash index?', 'How do you decide column order in a composite index?', 'What is a covering index?'],
        commonMistakes: ['Indexing every column', 'Ignoring the leftmost-prefix rule', 'Wrapping indexed columns in functions in WHERE clauses'],
        experienceLevel: '2+ years',
      }],
      keyTakeaways: ['Index for your query patterns, and check plans with EXPLAIN.'],
      hashtags: tags('#Databases', '#SQL', '#InterviewPrep'),
      captions: { linkedin: 'Interview question: how does a B-tree index speed up queries, and when does an index hurt?\n\nTry answering before reading the card. 👇' },
      altText: 'Interview question card about B-tree indexes with a short answer, explanation, follow-up questions and common mistakes.',
    },
  },
  {
    templateId: 'cheat-sheet', themeId: 'enterprise-blue', platform: 'LinkedIn',
    content: {
      topic: 'DSA Problem-Solving Patterns', category: 'Data Structures and Algorithms', contentType: 'cheat-sheet', difficulty: 'Interview-focused',
      title: 'DSA Patterns Cheat Sheet', subtitle: 'Recognise the pattern, then pick the technique.',
      cheatSheet: [
        { title: 'Arrays and strings', items: [
          { term: 'Two pointers', description: 'Sorted arrays, pair sums, removing duplicates in place.' },
          { term: 'Sliding window', description: 'Longest/shortest subarray or substring under a constraint.' },
          { term: 'Prefix sums', description: 'O(1) range-sum queries after O(n) preprocessing.' },
        ] },
        { title: 'Searching', items: [
          { term: 'Binary search', description: 'Sorted data or a monotonic answer space; O(log n).' },
          { term: 'Hash map lookup', description: 'Seen-before checks and counting in O(1) average.' },
        ] },
        { title: 'Graphs and trees', items: [
          { term: 'BFS', description: 'Shortest path in unweighted graphs, level order.' },
          { term: 'DFS / backtracking', description: 'Explore all paths, permutations and combinations.' },
          { term: 'Topological sort', description: 'Ordering tasks with dependencies in a DAG.' },
        ] },
        { title: 'Optimisation', items: [
          { term: 'Dynamic programming', description: 'Overlapping subproblems and optimal substructure.' },
          { term: 'Greedy', description: 'Local choice provably leads to a global optimum.' },
          { term: 'Heap / top-k', description: 'k largest/smallest elements, merging sorted lists.' },
        ] },
      ],
      keyTakeaways: ['Clarify constraints first; input size often hints at the expected complexity.'],
      hashtags: tags('#DSA', '#LeetCode', '#CodingInterview'),
      captions: { linkedin: 'Most coding interview problems map to a small set of patterns.\n\nSave this cheat sheet and practise recognising the pattern before writing code.' },
      altText: 'Cheat sheet of DSA problem-solving patterns grouped into arrays, searching, graphs and optimisation.',
    },
  },
  {
    templateId: 'dos-donts', themeId: 'clean-white', platform: 'LinkedIn',
    content: {
      topic: 'Database Sharding', category: 'Database Engineering', contentType: 'best-practices', difficulty: 'Advanced',
      title: 'Database Sharding: Do and Avoid', subtitle: 'Splitting data across nodes scales writes, if you choose the shard key well.',
      dos: ['Pick a high-cardinality shard key that matches your main access pattern', 'Keep related data on the same shard to avoid cross-shard joins', 'Plan for resharding with consistent hashing or many logical shards', 'Monitor per-shard load to detect hot spots early'],
      donts: ['Shard before simpler options (indexes, caching, read replicas) are exhausted', 'Use monotonically increasing keys with range sharding (hot last shard)', 'Rely on cross-shard transactions for common requests', 'Forget backups and schema migrations must run on every shard'],
      keyTakeaways: ['The shard key is the most important and hardest-to-change decision.'],
      hashtags: tags('#Databases', '#Scalability', '#SystemDesign'),
      captions: { linkedin: 'Sharding is powerful and expensive. Most of its pain comes from one decision: the shard key.\n\nHere is what to do and what to avoid.' },
      altText: 'Two panels listing best practices and mistakes to avoid when sharding a database.',
    },
  },
  {
    templateId: 'myth-fact', themeId: 'purple-ai', platform: 'Instagram',
    content: {
      topic: 'OAuth vs JWT vs SAML', category: 'Cybersecurity', contentType: 'myth-fact', difficulty: 'Intermediate',
      title: 'OAuth, JWT and SAML: Myths vs Facts', subtitle: 'They are often compared, but they are not the same kind of thing.',
      mythsFacts: [
        { myth: 'JWT is an authentication protocol.', fact: 'JWT is a token format. Protocols such as OAuth 2.0 and OpenID Connect may use JWTs.' },
        { myth: 'OAuth 2.0 tells you who the user is.', fact: 'OAuth 2.0 is for delegated authorization. OpenID Connect adds authentication on top.' },
        { myth: 'SAML is obsolete.', fact: 'SAML 2.0 is still widely used for enterprise single sign-on.' },
        { myth: 'A signed JWT is encrypted.', fact: 'Signing (JWS) prevents tampering; the payload is readable unless encrypted (JWE).' },
      ],
      keyTakeaways: ['Never put secrets in a JWT payload unless it is encrypted.'],
      hashtags: tags('#OAuth', '#JWT', '#Security'),
      captions: { instagram: 'OAuth ≠ JWT ≠ SAML 🔐\nSwipe-proof facts for your next interview. Save it!' },
      altText: 'Four myth and fact pairs clarifying the differences between OAuth 2.0, OpenID Connect, JWT and SAML.',
    },
  },
];
