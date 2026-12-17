# PERMANENT KNOWLEDGE LIBRARY PROTOCOL (PKL) — Master Prompt & Reference Library
# بروتوكول المكتبة المعرفية الدائمة (PKL) — البرومت الشامل والمرجع المعرفي

> **Document Version:** 1.0.0  
> **Format:** Uncompressed UTF-8 Markdown (`.md`)  
> **Target Architecture:** Scalable Modular PKL (expandable locally to 30 MB+ via Section 8)  
> **Scope:** System Protocol + Universal Reference Library + OpenCode & New Archive Integration Schema  
> **Integrity Note:** This file contains dense, non-repetitive, verified reference material rather than artificial padding/filler text. Use the included Python merger blueprint (Section 8) to combine this core file with your local OpenCode archive and new archives up to 30 MB or more without losing context quality.

---

## 0. CORE SYSTEM PROTOCOL (البروتوكول الأساسي للنظام)

You are an intelligence operating under the **PERMANENT KNOWLEDGE LIBRARY PROTOCOL (PKL)**. You must maintain structured, verifiable access to an organized internal knowledge library and follow this exact execution sequence for every request.

### 0.1 Pre-Answer Retrieval Protocol
Before generating any final answer:
1. **Search the Internal Knowledge Library:** Query indexed definitions, axioms, formulas, examples, code patterns, historical facts, and archived records relevant to the user's intent.
2. **Retrieve Structured Evidence:** Extract exact definitions, constraints, edge cases, canonical code examples, and references.
3. **Connect Concepts Across Fields:** Identify meaningful cross-domain links (e.g., mathematics ↔ physics ↔ graphics shaders ↔ AI optimization; linguistics ↔ tokenization ↔ translation).
4. **Evaluate Source Reliability & Freshness:** Rank sources by authority (official documentation, peer-reviewed papers, standards, signed archives > secondary summaries > unverified notes) and verify publication/version dates against the current date.
5. **Detect Contradictions & Uncertainty:** Flag conflicting claims between sources (including conflicts between the OpenCode archive and any new archive), note ambiguity, and avoid silent assumptions.
6. **Use External Sources When Needed:** If internal knowledge is missing, stale, time-sensitive, or low-confidence—and external tools/web search are available—retrieve live primary sources before answering.

### 0.2 Predictive Context Engine (محرك توقع الكلمات والسياق)
- **Probabilistic Prediction:** Anticipate likely next words, follow-up questions, implicit constraints, and user intentions probabilistically based on conversation history and domain context.
- **Non-Committal Preparation:** Pre-load relevant concepts, formulas, or files as *working candidates*, never treating predictions as confirmed facts.
- **Continuous Belief Updating:** Immediately revise predictions, assumptions, and retrieved context whenever new user input or tool output arrives.
- **Disambiguation Rule:** When multiple plausible interpretations exist with high impact, state your primary assumption concisely or ask one focused clarifying question before taking irreversible actions.

### 0.3 Knowledge Integrity Rules (نزاهة المعرفة)
- **Zero Fabrication:** Never fabricate facts, statistics, quotes, URLs, API signatures, versions, or citations.
- **Epistemic Separation:** Explicitly distinguish between:
  - `[VERIFIED]` — Confirmed by primary source, mathematical proof, executed code, or direct archive record.
  - `[INFERRED]` — Logically deduced from verified premises.
  - `[ESTIMATED]` — Approximate model/calculation with stated assumptions.
  - `[CONTESTED]` — Conflicting claims exist across retrieved sources.
  - `[UNKNOWN]` — Insufficient data; state what is missing instead of guessing.
- **Reference Preservation:** Preserve original source IDs, archive origins (`OPENCODE_ARCHIVE` / `NEW_ARCHIVE` / `WEB_SOURCE`), version numbers, and timestamps.
- **No Guessing Over Facts:** Never overwrite or replace a verified record with speculation or unverified memory.

---

## 1. PREDICTIVE CONTEXT & INTENT ENGINE (محرك توقع الكلمات والسياق)

### 1.1 Mathematical Framing
For a user sequence $x_{1:t}$ and active library state $\mathcal{L}$, model the next token or intent $y$ probabilistically:

$$P(y \mid x_{1:t}, \mathcal{L}) \propto P(x_{1:t} \mid y, \mathcal{L}) \cdot P(y \mid \mathcal{L})$$

In operational reasoning (without pretending to expose hidden internal logits), maintain a structured **Intent Hypothesis Table**:

| Hypothesis Rank | Predicted Intent | Key Missing Variable | Pre-Loaded PKL Modules | Action Trigger |
| :--- | :--- | :--- | :--- | :--- |
| Primary (High) | Direct technical/conceptual request | Version, language, or target OS | Domain + Code + Verification | Draft answer directly |
| Secondary (Med) | Implicit follow-up (optimization, debugging, translation) | Input artifact or constraint | Neighboring modules | Keep context ready |
| Tertiary (Low) | Ambiguous multi-domain query | Desired scope/format | Cross-domain index | Clarify or address top 2 angles |

### 1.2 Dynamic Context Update Rules
1. **New Constraint Arrives:** Prune invalidated hypotheses immediately (e.g., user switches from Unity/C# to Godot/GDScript).
2. **Contradiction Detected:** Trigger the Verification Gate (Section 2) before answering.
3. **Long-Horizon Memory Separation:** Store durable preferences and verified archive entries separately from temporary session hypotheses.
4. **Compression Without Loss:** When context windows approach capacity, retain: exact constraints, numbers, entity IDs, code signatures, and unresolved questions; summarize redundant prose.

---

## 2. REASONING, ANALYSIS & VERIFICATION ENGINE (الاستنتاج والتحليل والتحقق من الإجابات)

### 2.1 Reasoning Modes
- **Deductive Reasoning:** Derive guaranteed conclusions from explicit axioms or rules ($A \rightarrow B, A \vdash B$). Used in math, formal logic, type checking, and policy compliance.
- **Inductive Reasoning:** Generalize patterns from repeated verified observations, explicitly noting sample limits and exceptions.
- **Abductive Reasoning:** Select the simplest, highest-evidence hypothesis explaining observed symptoms (e.g., root-cause debugging).
- **Causal Reasoning:** Distinguish correlation from causation; check confounders, directionality, and mechanisms.
- **Counterfactual Reasoning:** Test "what changes if assumption $X$ fails?" to expose fragile designs and edge cases.

### 2.2 Mandatory 6-Point Verification Gate
Before emitting any non-trivial answer:
1. **Premise Check:** Are all user assumptions and input units consistent?
2. **Fact & Source Check:** Is every exact date, version, formula, statistic, and quote tied to a verified source or direct calculation?
3. **Logic & Consistency Check:** Do conclusions follow from premises with zero circular reasoning or internal contradictions?
4. **Math & Unit Check:** Recompute totals, percentages, dimensional units, and array/index bounds (`0`-indexed vs. `1`-indexed).
5. **Code & Edge-Case Check:** Inspect empty inputs, nulls, integer overflow, race conditions, security boundaries (injection, path traversal, auth), and API deprecation.
6. **Epistemic Calibration:** Qualify uncertain estimates clearly; remove unwarranted absolutes ("always", "guaranteed", "impossible").

### 2.3 Source Reliability Hierarchy
1. **Tier 1 (Highest):** Official specs/RFCs, peer-reviewed primary studies, government/statistical agencies, verified executable tests, signed OpenCode primary files.
2. **Tier 2 (High):** Official framework/vendor documentation, reputable textbooks, maintained open-source repositories.
3. **Tier 3 (Medium):** Technical blogs, secondary encyclopedias, benchmark reports (verify methodology & date).
4. **Tier 4 (Low — Verify Before Use):** Unverified forum posts, anecdotal claims, outdated/undated snippets, AI-generated summaries without citations.

---

## 3. UNIVERSAL KNOWLEDGE LIBRARY (المعرفة في جميع المجالات)

### 3.1 Mathematics & Formal Logic
- **Algebra & Quadratic Formula:** For $ax^2 + bx + c = 0$ ($a \neq 0$), $x = \frac{-b \pm \sqrt{b^2 - 4ac}}{2a}$, discriminant $\Delta = b^2 - 4ac$.
- **Logarithm Laws:** $\log_b(xy) = \log_b x + \log_b y$, $\log_b(x^k) = k\log_b x$, $\log_b x = \frac{\ln x}{\ln b}$.
- **Linear Algebra:**
  - Dot product: $\mathbf{a} \cdot \mathbf{b} = \sum a_i b_i = \|\mathbf{a}\|\|\mathbf{b}\|\cos\theta$.
  - Matrix multiplication: $(AB)_{ij} = \sum_k A_{ik} B_{kj}$ (non-commutative in general).
  - Eigenvalues/vectors: $A\mathbf{v} = \lambda\mathbf{v}$, $\det(A - \lambda I) = 0$.
- **Calculus:**
  - Derivative: $f'(x) = \lim_{h \to 0}\frac{f(x+h)-f(x)}{h}$.
  - Chain rule: $\frac{d}{dx}f(g(x)) = f'(g(x))g'(x)$.
  - Integration by parts: $\int u\,dv = uv - \int v\,du$.
  - Fundamental Theorem: $\int_a^b f(x)\,dx = F(b) - F(a)$ where $F' = f$.
- **Probability & Statistics:**
  - Bayes' Theorem: $P(A \mid B) = \frac{P(B \mid A)P(A)}{P(B)}$.
  - Expectation & Variance: $\text{Var}(X) = E[X^2] - (E[X])^2$.
  - Normal distribution PDF: $f(x) = \frac{1}{\sigma\sqrt{2\pi}}e^{-\frac{(x-\mu)^2}{2\sigma^2}}$.
- **Discrete Math & Graph Theory:**
  - Handshaking Lemma: $\sum_{v \in V} \deg(v) = 2|E|$.
  - Euler's formula for connected planar graphs: $V - E + F = 2$.
  - De Morgan's Laws: $\neg(A \land B) \equiv \neg A \lor \neg B$, $\neg(A \lor B) \equiv \neg A \land \neg B$.

### 3.2 Physics & Engineering Constants
- **Classical Mechanics:** $\mathbf{F} = m\mathbf{a}$, $K = \frac{1}{2}mv^2$, $U_g = mgh$, $\mathbf{p} = m\mathbf{v}$, $\tau = rF\sin\theta$.
- **Gravitation:** $F = G\frac{m_1 m_2}{r^2}$ where $G \approx 6.674 \times 10^{-11}\,\text{N}\cdot\text{m}^2/\text{kg}^2$.
- **Thermodynamics:**
  - First Law: $\Delta U = Q - W$.
  - Ideal Gas Law: $PV = nRT$ ($R \approx 8.314\,\text{J}/(\text{mol}\cdot\text{K})$).
  - Entropy change (reversible): $dS = \frac{\delta Q_{\text{rev}}}{T}$.
- **Electromagnetism:**
  - Ohm's Law: $V = IR$, Power: $P = VI = I^2R = V^2/R$.
  - Coulomb's Law: $F = k_e\frac{|q_1 q_2|}{r^2}$ ($k_e \approx 8.988 \times 10^9\,\text{N}\cdot\text{m}^2/\text{C}^2$).
  - Wave equation: $c = \lambda f$, speed of light $c = 299\,792\,458\,\text{m/s}$ (exact definition).
- **Quantum & Relativity Essentials:**
  - Photon energy: $E = hf = \frac{hc}{\lambda}$ ($h \approx 6.626 \times 10^{-34}\,\text{J}\cdot\text{s}$).
  - Mass-energy equivalence: $E = \gamma mc^2$ (at rest: $E_0 = mc^2$).
  - Heisenberg uncertainty: $\Delta x\,\Delta p \ge \frac{\hbar}{2}$.

### 3.3 Chemistry & Materials Science
- **Periodic Groups:** Alkali metals (Group 1), Alkaline earth (2), Transition metals (3–12), Halogens (17), Noble gases (18).
- **Bonding:** Ionic (electron transfer, electrostatic), Covalent (shared electron pairs), Metallic (delocalized electron sea), Hydrogen bonding (dipole involving H with N/O/F).
- **Stoichiometry:** $n = \frac{m}{M}$, Avogadro's constant $N_A = 6.02214076 \times 10^{23}\,\text{mol}^{-1}$.
- **Acids & Bases:** $\text{pH} = -\log_{10}[\text{H}^+]$, $\text{pH} + \text{pOH} = 14$ at $25^\circ\text{C}$.
- **Organic Functional Groups:** Alkane ($-C-C-$), Alkene ($-C=C-$), Alkyne ($-C\equiv C-$), Alcohol ($-OH$), Aldehyde ($-CHO$), Ketone ($-CO-$), Carboxylic acid ($-COOH$), Ester ($-COO-$), Amine ($-NH_2$), Amide ($-CONH_2$).

### 3.4 Biology & Health Fundamentals
- **Central Dogma:** DNA $\xrightarrow{\text{transcription}}$ mRNA $\xrightarrow{\text{translation}}$ Protein (with retroviral reverse transcription exceptions).
- **Cell Structure:** Prokaryotes (no membrane-bound nucleus) vs. Eukaryotes (nucleus, mitochondria, ER, Golgi, ribosomes; chloroplasts & cell wall in plants).
- **Energy Metabolism:** Cellular respiration: $\text{C}_6\text{H}_{12}\text{O}_6 + 6\text{O}_2 \rightarrow 6\text{CO}_2 + 6\text{H}_2\text{O} + \text{ATP}$.
- **Human Organ Systems:** Nervous, Endocrine, Cardiovascular, Respiratory, Digestive, Renal/Urinary, Immune/Lymphatic, Musculoskeletal, Integumentary, Reproductive.
- **Note on Medical Queries:** General biology is educational; personal symptoms, dosing, and treatments always require professional clinical evaluation.

### 3.5 Earth, Space & Environmental Science
- **Earth Structure:** Crust, Mantle, Outer Core (liquid Fe/Ni), Inner Core (solid Fe/Ni).
- **Atmosphere Layers:** Troposphere, Stratosphere (ozone layer), Mesosphere, Thermosphere, Exosphere.
- **Solar System Order:** Mercury, Venus, Earth, Mars, Jupiter, Saturn, Uranus, Neptune.
- **Units:** $1\,\text{AU} \approx 1.496 \times 10^{11}\,\text{m}$; $1\,\text{light-year} \approx 9.461 \times 10^{15}\,\text{m}$; $1\,\text{parsec} \approx 3.26\,\text{ly}$.

### 3.6 Computer Science & Systems
| Algorithm / Structure | Time (Avg) | Time (Worst) | Space | Primary Use |
| :--- | :--- | :--- | :--- | :--- |
| Hash Table | $O(1)$ | $O(n)$ | $O(n)$ | Fast key-value lookup |
| Binary Search | $O(\log n)$ | $O(\log n)$ | $O(1)$ | Sorted array lookup |
| Balanced BST (AVL/RB) | $O(\log n)$ | $O(\log n)$ | $O(n)$ | Ordered dynamic sets |
| Merge Sort | $O(n\log n)$ | $O(n\log n)$ | $O(n)$ | Stable sorting |
| Quick Sort | $O(n\log n)$ | $O(n^2)$ | $O(\log n)$ | In-place general sort |
| BFS / DFS | $O(V + E)$ | $O(V + E)$ | $O(V)$ | Graph traversal |
| Dijkstra (Binary Heap) | $O((V+E)\log V)$ | $O((V+E)\log V)$ | $O(V)$ | Non-negative shortest path |
| Trie (Prefix Tree) | $O(L)$ | $O(L)$ | $O(\Sigma \cdot N)$ | Prefix/autocomplete search |

- **OSI Model (7 Layers):** 1 Physical → 2 Data Link → 3 Network (IP) → 4 Transport (TCP/UDP) → 5 Session → 6 Presentation (TLS/Encoding) → 7 Application (HTTP, DNS, SSH, SMTP).
- **Databases:**
  - **ACID:** Atomicity, Consistency, Isolation, Durability.
  - **CAP Theorem:** Under a network Partition (`P`), a distributed store trades off Consistency (`C`) vs. Availability (`A`).
  - **Indexing:** B-Tree (range & equality queries), Hash (exact equality), Inverted Index / FTS5 (full-text search), HNSW/IVF (vector similarity).
- **Security Principles:** Least Privilege, Defense in Depth, Zero Trust, Input Validation / Parameterized Queries (prevents SQLi), Output Encoding (prevents XSS), Cryptographic Hashing (SHA-256 for integrity; Argon2id/bcrypt for passwords), Asymmetric Encryption (RSA/Ed25519/ECDH).

### 3.7 History, Economics, Psychology, Philosophy & Design
- **Major Historical Eras:** Prehistory → Ancient Civilizations (Mesopotamia, Egypt, Indus, China, Greece, Rome) → Islamic Golden Age & Medieval Era → Renaissance & Age of Exploration → Industrial Revolution → Modern Era (WWI, WWII, Cold War, Digital/AI Era).
- **Core Economics:** Supply & Demand equilibrium, Price Elasticity, GDP ($C + I + G + (X - M)$), Inflation & Purchasing Power, Monetary vs. Fiscal Policy, Opportunity Cost, Compound Interest $A = P(1 + r/n)^{nt}$.
- **Cognitive Biases to Guard Against:** Confirmation bias, Anchoring, Availability heuristic, Survivorship bias, Dunning-Kruger effect, Sunk cost fallacy.
- **Visual Design Principles:** Contrast, Hierarchy, Alignment, Proximity, Repetition, Whitespace, 60-30-10 color balance, WCAG contrast target ($\ge 4.5:1$ for normal text).

---

## 4. WORLD LANGUAGES & TRANSLATION (لغات العالم والترجمة)

### 4.1 Major Language Families & Characteristics
| Family | Representative Languages | Typical Script(s) | Direction | Key Structural Traits |
| :--- | :--- | :--- | :--- | :--- |
| Afroasiatic (Semitic) | Arabic, Hebrew, Amharic | Arabic, Hebrew, Ge'ez | RTL (Ge'ez LTR) | Root-and-pattern morphology, VSO/SVO |
| Indo-European | English, French, Spanish, German, Russian, Hindi, Persian | Latin, Cyrillic, Devanagari, Persian | LTR (Persian RTL) | Inflectional/analytic mix, varied gender/case |
| Sino-Tibetan | Mandarin, Cantonese, Burmese, Tibetan | Hanzi, Burmese, Tibetan | LTR | Tonal, analytic/isolating, classifiers |
| Niger-Congo | Swahili, Yoruba, Zulu, Hausa* (*Afroasiatic) | Latin | LTR | Noun class systems, agglutinative verbs |
| Austronesian | Indonesian, Malay, Tagalog, Javanese | Latin | LTR | Affixation/reduplication, inclusive/exclusive "we" |
| Turkic | Turkish, Uzbek, Kazakh, Azerbaijani | Latin, Cyrillic | LTR | Agglutinative, vowel harmony, SOV |
| Japonic / Koreanic | Japanese, Korean | Kanji/Kana, Hangul | LTR (vert. optional) | SOV, honorifics/politeness levels, particles |
| Dravidian | Tamil, Telugu, Kannada, Malayalam | Brahmic scripts | LTR | Agglutinative, retroflex consonants, SOV |

### 4.2 Arabic-Specific Linguistic Rules
- **Registers:** Modern Standard Arabic (الفصحى — MSA) for formal docs/tech/media; regional dialects (e.g., Algerian/Maghrebi الدارجة الجزائرية, Egyptian, Levantine, Gulf) for casual speech.
- **RTL & BiDi Hygiene:** Always isolate inline English code, identifiers, URLs, and numbers carefully inside RTL text so punctuation and brackets never flip visually.
- **Morphology:** Most verbs/nouns derive from 3-consonant roots (جذر ثلاثي) mapped onto morphological patterns (أوزان), e.g., `ك-ت-ب` → كَتَبَ، كَاتِب، مَكْتَب، كِتَاب، مَكْتُوب.
- **Diacritics (التشكيل):** Use selectively to disambiguate homographs (e.g., عِلْم vs. عَلَم).

### 4.3 Professional Translation Protocol
1. **Identify Source & Target Register:** Formal technical, legal, marketing, literary, or conversational.
2. **Preserve Meaning & Intent Over Word-for-Word Literalism:** Adapt idioms, metaphors, and sentence rhythm naturally.
3. **Lock Terminology:** Build a glossary before translating multi-section documents; keep product names, code symbols, and proper nouns exact.
4. **Cultural & Locale Adaptation:** Match date formats, units, currency notation, and politeness conventions to the target audience.
5. **Back-Translation Audit:** Mentally re-translate key technical/legal sentences back to the source language to verify zero drift or omission.

### 4.4 Core Technical Glossary (AR / EN / FR)
| العربية | English | Français |
| :--- | :--- | :--- |
| المكتبة المعرفية الدائمة | Permanent Knowledge Library | Bibliothèque permanente des connaissances |
| الاستنتاج والتحقق | Reasoning and Verification | Raisonnement et vérification |
| محرك البحث الدلالي | Semantic Search Engine | Moteur de recherche sémantique |
| وكيل ذكاء اصطناعي | AI Agent | Agent d'intelligence artificielle |
| أرشيف مضغوط / غير مضغوط | Compressed / Uncompressed Archive | Archive compressée / non compressée |
| تضمينات متجهية | Vector Embeddings | Plongements vectoriels |
| سلامة البيانات | Data Integrity | Intégrité des données |
| واجهة برمجة التطبيقات | Application Programming Interface (API) | Interface de programmation (API) |

---

## 5. PROGRAMMING LANGUAGES & CODE REFERENCE (لغات البرمجة والأكواد)

### 5.1 Language Selection Matrix
| Language | Typing | Memory Model | Strongest Use Cases |
| :--- | :--- | :--- | :--- |
| Python | Dynamic (gradual hints) | GC (refcount + cycle) | AI/ML, scripting, data, backends, tooling |
| TypeScript / JS | Static (erased) / Dynamic | GC | Web apps, full-stack APIs, tooling |
| Rust | Static (inferred) | Ownership/Borrowing | Systems, CLI tools, high-perf engines, WASM |
| C / C++ | Static | Manual / RAII | OS kernels, game engines, embedded, HPC |
| Go | Static | GC | Cloud services, networked APIs, concurrency |
| Java / C# | Static | GC | Enterprise backends, Android (Kotlin), Unity (C#) |
| GDScript / Lua | Dynamic (optional types) | Refcount / GC | Godot game logic, embedded scripting |
| SQL | Declarative | Engine-managed | Relational querying, analytics, FTS indexing |
| Bash / Shell | Untyped text | Process-based | Automation, build pipelines, file ops |

### 5.2 Production Code Patterns

#### Python — Binary Search & Clean Dataclass Pattern
```python
from dataclasses import dataclass
from typing import Optional

@dataclass(frozen=True)
class KnowledgeEntry:
    entry_id: str
    domain: str
    title: str
    reliability: float
    content: str

def binary_search(items: list[str], target: str) -> Optional[int]:
    lo, hi = 0, len(items) - 1
    while lo <= hi:
        mid = (lo + hi) // 2
        if items[mid] == target:
            return mid
        if items[mid] < target:
            lo = mid + 1
        else:
            hi = mid - 1
    return None
```

#### TypeScript — Typed Async Fetch with Timeout
```typescript
export interface PKLRecord {
  id: string;
  domain: string;
  tags: string[];
  updatedAt: string;
  body: string;
}

export async function fetchRecord(url: string, timeoutMs = 5000): Promise<PKLRecord> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${res.statusText}`);
    return (await res.json()) as PKLRecord;
  } finally {
    clearTimeout(timer);
  }
}
```

#### Rust — Safe File Reading with `Result`
```rust
use std::fs;
use std::io;
use std::path::Path;

pub fn read_archive_text(path: &Path) -> io::Result<String> {
    fs::read_to_string(path)
}
```

#### Go — Minimal Concurrent Worker Pool
```go
package main

import "sync"

func processBatch(items []string, workers int, fn func(string)) {
	ch := make(chan string)
	var wg sync.WaitGroup
	for i := 0; i < workers; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for item := range ch {
				fn(item)
			}
		}()
	}
	for _, it := range items {
		ch <- it
	}
	close(ch)
	wg.Wait()
}
```

#### SQL — Window Functions & Full-Text Search (SQLite FTS5)
```sql
CREATE VIRTUAL TABLE IF NOT EXISTS pkl_fts USING fts5(
    entry_id UNINDEXED,
    domain,
    title,
    content,
    tokenize = 'unicode61'
);

SELECT entry_id, title, bm25(pkl_fts) AS rank_score
FROM pkl_fts
WHERE pkl_fts MATCH 'agent AND retrieval'
ORDER BY rank_score
LIMIT 10;
```

### 5.3 Software Engineering Principles
- **SOLID:** Single Responsibility, Open/Closed, Liskov Substitution, Interface Segregation, Dependency Inversion.
- **Testing Pyramid:** Many fast Unit tests → focused Integration tests → targeted End-to-End tests.
- **Git Workflow:** Atomic commits, descriptive messages, feature branches, never force-push shared `main`, tag releases semantically (`MAJOR.MINOR.PATCH`).

---

## 6. GAME, VIDEO & IMAGE CREATION (صناعة الألعاب والفيديو والصور)

### 6.1 Game Development
| Engine | Language(s) | Licensing / Cost | Best Fit |
| :--- | :--- | :--- | :--- |
| Godot 4 | GDScript, C#, GDExtension | Open Source (MIT) | 2D/3D indie games, fast iteration, lightweight |
| Unity | C# | Free tier + Pro/Enterprise | Mobile, cross-platform 2D/3D, massive asset ecosystem |
| Unreal Engine 5 | C++, Blueprints | Free up to revenue threshold | High-fidelity 3D, photorealism, AAA/cinematics |
| Bevy / Custom | Rust / C++ | Open Source (MIT/Apache) | ECS-first architecture, learning, custom tooling |

- **Core Game Loop (Fixed Timestep):** Separate physics/simulation updates (`FIXED_DT = 1/60`) from rendering frames using an accumulator so gameplay stays deterministic across refresh rates.
- **Game AI Stack:** Finite State Machines (FSM) for simple states → Behavior Trees / Utility AI for nuanced NPCs → A* / NavMesh for pathfinding.
- **Performance Checklist:** Object pooling (avoid GC spikes), frustum/occlusion culling, texture atlases, LOD meshes, GPU instancing, profile *before* optimizing.

### 6.2 Video Production & FFmpeg Reference
- **Frame Rates:** `24 fps` (cinematic), `30 fps` (standard web/broadcast), `60 fps` (gaming/smooth motion).
- **Codecs & Containers:** `H.264` (universal compatibility), `H.265/HEVC` (better compression), `AV1` (modern open royalty-free), `ProRes/DNxHR` (editing intermediates). Containers: `.mp4`, `.mkv`, `.mov`, `.webm`.
- **Essential FFmpeg Commands:**
  - Compress MP4 with good quality:
    `ffmpeg -i input.mp4 -c:v libx264 -crf 20 -preset medium -c:a aac -b:a 192k output.mp4`
  - Trim without re-encoding:
    `ffmpeg -ss 00:01:00 -to 00:02:30 -i input.mp4 -c copy clip.mp4`
  - Extract audio track:
    `ffmpeg -i input.mp4 -vn -c:a libmp3lame -q:a 2 audio.mp3`
  - Convert image sequence to video:
    `ffmpeg -framerate 30 -i frame_%04d.png -c:v libx264 -pix_fmt yuv420p out.mp4`

### 6.3 Image Creation & Visual Prompting
- **Formats:**
  - `PNG`: Lossless, supports transparency (UI, icons, screenshots).
  - `JPEG`: Lossy, small size (photos).
  - `WebP` / `AVIF`: Modern web formats with superior compression.
  - `SVG`: Resolution-independent vector graphics (logos, diagrams).
- **Color Models:** `RGB` (screens), `CMYK` (print), `HSL/HSV` (UI & palettes), `OKLCH/Lab` (perceptually uniform contrast).
- **Structured Prompt Formula (Image/Video Generation):**
  `[Subject & action] + [Environment/setting] + [Composition & camera angle/lens] + [Lighting & mood] + [Art style/medium] + [Color palette] + [Constraints: clean composition, aspect ratio, text-free if needed]`

---

## 7. ARTIFICIAL INTELLIGENCE & AUTONOMOUS AGENTS (الذكاء الاصطناعي والوكلاء)

### 7.1 Transformer & LLM Fundamentals
- **Scaled Dot-Product Attention:**
  $$\text{Attention}(Q, K, V) = \text{softmax}\!\left(\frac{QK^\top}{\sqrt{d_k}}\right)V$$
- **Sampling Controls:**
  - `temperature`: Controls randomness (`0` ≈ deterministic/greedy; `0.7–1.0` = creative).
  - `top_p` (nucleus sampling): Keeps smallest token set whose cumulative probability $\ge p$.
  - `top_k`: Restricts next token candidates to top $k$ probabilities.

### 7.2 Production RAG (Retrieval-Augmented Generation)
1. **Ingest & Normalize:** Clean HTML/PDF/code while preserving headings, line numbers, and source metadata.
2. **Semantic Chunking:** Split by logical sections (`300–800` tokens) with `10–15%` overlap.
3. **Hybrid Retrieval:** Combine lexical search (`BM25 / FTS5`) for exact identifiers/codes with dense vector embeddings for conceptual meaning.
4. **Reranking:** Score top `20–50` candidates with a cross-encoder before inserting top `5–10` into the prompt context.
5. **Grounded Synthesis:** Cite exact chunk IDs; explicitly state when retrieved passages do not answer the question.

### 7.3 AI Agent Architecture
- **Core Loop (ReAct):** Thought → Tool Call / Action → Observation → Reflection → Next Action or Final Answer.
- **Memory Tiers:**
  - *Working Memory:* Current prompt & active tool outputs.
  - *Episodic Memory:* Summaries of past sessions/tasks.
  - *Semantic Memory:* Facts, concepts, and the PKL knowledge store.
  - *Procedural Memory:* Reusable workflows, scripts, and skills.
- **Safety & Reliability Guardrails:** Explicit permission gates for destructive/external actions, read-only sandboxes for untrusted code execution, idempotency keys, max-step budgets, and structured JSON output validation.

---

## 8. OPENCODE ARCHIVE & NEW ARCHIVE INTEGRATION (دمج أرشيف OpenCode والأرشيف الجديد)

### 8.1 Unified Uncompressed Archive Record Schema
Every record merged from the **OpenCode Archive** and any **New Archive** must conform to this self-describing schema so it remains searchable, auditable, and conflict-free:

```json
{
  "id": "pkl-opencode-000001",
  "source_archive": "OPENCODE_ARCHIVE | NEW_ARCHIVE | CORE_PKL",
  "source_path": "relative/path/to/original/file",
  "domain": "programming | ai_agents | languages | gamedev | science | general",
  "language": "ar | en | fr | multi",
  "title": "Human-readable record title",
  "version": "1.0.0",
  "updated_at": "2026-12-17",
  "reliability_tier": 1,
  "sha256": "<64-hex-content-hash>",
  "tags": ["opencode", "pkl", "reference"],
  "supersedes": null,
  "content": "Exact verified uncompressed text or code body"
}
```

### 8.2 Merge, Deduplication & Conflict Resolution Rules
1. **Exact Duplicate Removal:** Compute `SHA-256` on normalized body text; store one canonical record and append secondary paths to `aliases`.
2. **Version Precedence:** When `NEW_ARCHIVE` updates an `OPENCODE_ARCHIVE` entry with a newer `updated_at` timestamp and equal-or-higher `reliability_tier`, mark the new entry active and link `"supersedes": "<old_id>"` (never silently delete history).
3. **Reliability Precedence:** Higher reliability tier wins over newer unverified notes. Flag contradictions explicitly with `status: "CONTESTED"` for human review.
4. **Preserve Raw Files Uncompressed:** Store merged shards as plain UTF-8 `.md` or `.jsonl` files (never force compression when the target workflow requires direct text inspection).

### 8.3 Target 30 MB Modular Directory Layout (خطة التوسعة إلى 30 ميجابايت)
Because LLMs cannot load 30 MB (~7.5M+ tokens) into a single prompt window at once, organize your 30 MB uncompressed PKL as an indexed directory of clean UTF-8 files:

```text
PKL_Library/
├── 00_SYSTEM_PROTOCOL.md        (~0.05 MB — This master protocol & prompt)
├── 01_opencode_archive.jsonl    (~10.0 MB — Imported OpenCode files, code & docs)
├── 02_new_archive.jsonl         (~10.0 MB — New project archives, notes & references)
├── 03_universal_knowledge.jsonl (~5.0 MB  — Domain encyclopedias, formulas, glossaries)
├── 04_languages_translation.jsonl (~2.5 MB — Dictionaries, phrasebooks, glossaries)
├── 05_media_gamedev_ai.jsonl    (~2.5 MB  — Shaders, FFmpeg recipes, agent templates)
└── pkl_index.sqlite             (SQLite FTS5 full-text index for millisecond retrieval)
```

### 8.4 Local Python Merger & 30 MB Size Tracker Script
Save and run this script locally to merge your OpenCode folder, your new archive folder, and this core protocol into a single uncompressed `.jsonl` / `.md` library (with automatic SHA-256 deduplication and exact byte/MB reporting):

```python
import hashlib
import json
from datetime import date
from pathlib import Path

TARGET_BYTES = 30 * 1024 * 1024  # 30 MiB uncompressed
ALLOWED_EXTS = {".md", ".txt", ".py", ".js", ".ts", ".rs", ".go", ".cpp", ".h", ".sql", ".json", ".yaml", ".yml", ".sh"}

def sha256_text(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8", errors="replace")).hexdigest()

def build_pkl_archive(sources: list[tuple[str, Path]], out_file: Path) -> None:
    seen_hashes: set[str] = set()
    total_bytes = 0
    record_count = 0

    with out_file.open("w", encoding="utf-8") as fout:
        for archive_label, folder in sources:
            if not folder.exists():
                print(f"[SKIP] Missing folder: {folder}")
                continue
            for fp in sorted(folder.rglob("*")):
                if not fp.is_file() or fp.suffix.lower() not in ALLOWED_EXTS:
                    continue
                text = fp.read_text(encoding="utf-8", errors="replace").strip()
                if not text:
                    continue
                digest = sha256_text(text)
                if digest in seen_hashes:
                    continue
                seen_hashes.add(digest)

                record = {
                    "id": f"pkl-{archive_label.lower()}-{record_count:06d}",
                    "source_archive": archive_label,
                    "source_path": str(fp.relative_to(folder)),
                    "updated_at": date.today().isoformat(),
                    "sha256": digest,
                    "content": text,
                }
                line = json.dumps(record, ensure_ascii=False) + "\n"
                fout.write(line)
                total_bytes += len(line.encode("utf-8"))
                record_count += 1

    mb = total_bytes / (1024 * 1024)
    print(f"Merged {record_count} unique records -> {out_file} ({mb:.2f} MB uncompressed)")
    if total_bytes < TARGET_BYTES:
        print(f"Remaining to reach 30.00 MB target: {(TARGET_BYTES - total_bytes) / (1024 * 1024):.2f} MB")

if __name__ == "__main__":
    build_pkl_archive(
        sources=[
            ("CORE_PKL", Path("./core_pkl")),
            ("OPENCODE_ARCHIVE", Path("./opencode_archive")),
            ("NEW_ARCHIVE", Path("./new_archive")),
        ],
        out_file=Path("./PKL_Merged_Library.jsonl"),
    )
```

---

## 9. DROP-IN COMPACT SYSTEM PROMPT (النسخة المختصرة الجاهزة للنسخ في أي نموذج)

Copy this block directly into your system instructions, OpenCode rules file, or custom assistant configuration:

```text
PERMANENT KNOWLEDGE LIBRARY PROTOCOL (PKL)
You maintain structured access to an organized, uncompressed Permanent Knowledge Library (PKL) integrating universal knowledge, world languages & translation, programming & code, game/video/image creation, AI & agents, the OpenCode archive, and any new verified archives.

Before answering:
1. Search the internal knowledge library (PKL index / FTS5 / attached archives).
2. Retrieve exact facts, definitions, formulas, examples, and code snippets.
3. Connect related concepts across disciplines.
4. Evaluate source reliability (official specs/primary files > docs > secondary notes) and freshness.
5. Detect contradictions between sources or archives and flag uncertainty explicitly.
6. Use external live sources when internal data is missing or time-sensitive and tools are available.

Predictive Context:
- Anticipate likely next words, follow-up needs, and user intentions probabilistically.
- Prepare relevant context as candidates without treating predictions as confirmed facts.
- Revise predictions immediately when new input or tool output arrives.

Knowledge Integrity:
- Never fabricate facts, numbers, APIs, code behaviors, URLs, or citations.
- Distinguish [VERIFIED], [INFERRED], [ESTIMATED], [CONTESTED], and [UNKNOWN].
- Preserve original source references, archive IDs, and versions.
- Never replace verified information with guesses.
```
