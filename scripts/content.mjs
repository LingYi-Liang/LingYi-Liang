// Everything you'd want to edit lives here.
// After editing:  node scripts/observatory.mjs

export const LOGIN = 'LingYi-Liang';
export const SITE = 'https://lingyi-liang.github.io';
export const EMAIL = 'lingyi01525@gmail.com';

export const LINE = 'Just doing things I like. Geometry, perhaps? A triangle? A circle?';

// Pull requests merged upstream through an internal sync (Google's Copybara). GitHub marks them as
// closed; they count as merged only while the project's commit log still credits you.
export const SYNCED_MERGES = [
  'https://github.com/google/adk-python/pull/7568',
  'https://github.com/google/adk-python/pull/7583',
];

// Quiet upstream index beneath the starfield, ordered by technical depth.
// Every repo is verified against live GitHub merged data in observatory.mjs before writing.
export const MARKS = [
  {
    repo: 'google-deepmind/optax',
    display: 'google-deepmind/optax#1897',
    label: 'Optax (Google DeepMind)',
    note: 'PolyLoss gradient stability',
    url: 'https://github.com/google-deepmind/optax/pull/1897',
  },
  {
    repo: 'vllm-project/aibrix',
    display: 'vllm-project/aibrix',
    label: 'AIBrix (vLLM project)',
    note: 'KV cache & serving gateway',
    searchMerged: true,
  },
  {
    repo: 'vllm-project/vllm',
    display: 'vllm-project/vllm#62292',
    label: 'vLLM',
    note: 'benchmark statistics plotting',
    url: 'https://github.com/vllm-project/vllm/pull/62292',
  },
  {
    repo: 'google/adk-python',
    display: 'google/adk-python',
    label: 'ADK (Google)',
    note: 'session compaction',
    commitsLink: true,
  },
  {
    repo: 'apache/tvm-ffi',
    display: 'apache/tvm-ffi#867',
    label: 'TVM-FFI (Apache)',
    note: 'FFI dataclass unpacking',
    url: 'https://github.com/apache/tvm-ffi/pull/867',
  },
  {
    repo: 'kvcache-ai/Mooncake',
    display: 'kvcache-ai/Mooncake#4486',
    label: 'Mooncake (KVCache.AI)',
    note: 'KV store task quota',
    url: 'https://github.com/kvcache-ai/Mooncake/pull/4486',
  },
  {
    repo: 'Tencent-Hunyuan/UniRL',
    display: 'Tencent-Hunyuan/UniRL',
    label: 'UniRL (Tencent Hunyuan)',
    compact: true,
    searchMerged: true,
  },
  {
    repo: 'bytedance/deer-flow',
    display: 'bytedance/deer-flow',
    label: 'DeerFlow (ByteDance)',
    compact: true,
    searchMerged: true,
  },
];

// Standalone diary file in the repo root. Edit diary.md directly; observatory.mjs mirrors the
// latest entries into the folded corner at the bottom of README.md without ever overwriting diary.md.
export const DIARY = {
  file: 'diary.md',
  label: 'diary',
  previewCount: 5,
};

// Phrases that must never appear anywhere on the page (including alt text). The build fails if one does.
export const BANNED = [
  'merged into vLLM', 'vLLM contributor', 'Full-Stack', 'full-stack', '全栈', 'Mathematics Researcher', '数学研究者',
  'core contributor', 'maintainer', 'expert', '★', 'streak',
];
