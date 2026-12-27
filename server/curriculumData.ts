export interface StarterPrompt {
  id: string;
  title: string;
  category: string;
  prompt: string;
}

export interface CurriculumCard {
  id: string;
  index: string;
  title: string;
  category: string;
  summary: string;
  howItsBuilt: string[];
  pythonSnippet: string;
  askPrompt: string;
}

export interface QuizQuestion {
  id: string;
  topic: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  followUpPrompt: string;
}

export const STARTER_PROMPTS: StarterPrompt[] = [
  {
    id: "llm-scratch",
    title: "How are LLMs built from scratch?",
    category: "Architecture",
    prompt: "How are Large Language Models (LLMs) built from scratch, from pre-training to RLHF?",
  },
  {
    id: "rag-python",
    title: "How does RAG work in Python?",
    category: "Systems",
    prompt: "How does Retrieval-Augmented Generation (RAG) work in Python, and how do vector databases fit in?",
  },
  {
    id: "tokens-attention",
    title: "Explain tokens and self-attention simply",
    category: "Core Mechanics",
    prompt: "Explain tokens, embeddings, and self-attention with a simple real-world analogy.",
  },
  {
    id: "prompt-engineering",
    title: "Zero-shot vs Few-shot vs Chain-of-Thought",
    category: "Prompting",
    prompt: "Compare Zero-shot, Few-shot, and Chain-of-Thought prompting with short Python examples.",
  },
  {
    id: "diffusion-models",
    title: "How do diffusion image models work?",
    category: "Multimodal",
    prompt: "How do diffusion models generate images from noise step by step?",
  },
  {
    id: "agents-tools",
    title: "How do AI agents call Python tools?",
    category: "Agents",
    prompt: "How do AI agents use tool calling and function schemas to interact with Python backends?",
  },
];

export const CURRICULUM_CARDS: CurriculumCard[] = [
  {
    id: "genai-fundamentals",
    index: "01",
    title: "GenAI Fundamentals",
    category: "Foundations · Probability",
    summary:
      "Understand how generative models predict probability distributions over tokens rather than looking up canned answers.",
    howItsBuilt: [
      "Models learn statistical patterns across billions of text sequences during self-supervised pre-training.",
      "Next-token prediction estimates P(next_token | previous_tokens) across a fixed vocabulary.",
      "Sampling controls like temperature and top-p balance deterministic accuracy against creative variety.",
    ],
    pythonSnippet: `from google import genai
client = genai.Client()
res = client.models.generate_content(
    model="gemini-2.5-flash",
    contents="Explain next-token prediction in 2 sentences."
)
print(res.text)`,
    askPrompt: "Explain Generative AI fundamentals and how next-token prediction works with a simple analogy.",
  },
  {
    id: "how-llms-are-built",
    index: "02",
    title: "How LLMs Are Built (Transformers)",
    category: "Training · Architecture",
    summary:
      "Follow the three-stage pipeline that turns raw web text into an aligned conversational assistant.",
    howItsBuilt: [
      "Stage 1 (Pre-training): Transformer blocks stack Multi-Head Self-Attention and MLP layers over massive corpora.",
      "Stage 2 (Supervised Fine-Tuning): Curated instruction-response pairs teach the base model to follow directions.",
      "Stage 3 (RLHF / DPO): Human preference comparisons align helpfulness, tone, and safety guardrails.",
    ],
    pythonSnippet: `# Conceptual Transformer block flow
x = token_embeddings + positional_encoding
attn_out = multi_head_self_attention(Q=x, K=x, V=x)
x = layer_norm(x + attn_out)
logits = lm_head(feed_forward(x))`,
    askPrompt: "Walk me through the 3 stages of how LLMs are built: Pre-training, SFT, and RLHF/DPO.",
  },
  {
    id: "tokens-context",
    index: "03",
    title: "Tokens & Context Windows",
    category: "Tokenization · Memory",
    summary:
      "See how Byte-Pair Encoding splits words into subword chunks and why context windows govern cost and recall.",
    howItsBuilt: [
      "Tokenizers (BPE / SentencePiece) map text into integer IDs—roughly 4 characters per English token.",
      "Self-attention compares every token against every other token, scaling memory with context length.",
      "Sliding history windows cap conversation turns so latency and token budgets stay predictable.",
    ],
    pythonSnippet: `# Capping conversation history in Python
MAX_TURNS = 14
trimmed_history = history[-MAX_TURNS:]`,
    askPrompt: "How do tokenizers split text into tokens, and why do context windows have limits?",
  },
  {
    id: "prompt-engineering",
    index: "04",
    title: "Prompt Engineering",
    category: "Control · Structured Output",
    summary:
      "Shape model reliability using system instructions, few-shot examples, reasoning steps, and JSON schemas.",
    howItsBuilt: [
      "System prompts establish non-negotiable persona, domain scope, and refusal boundaries.",
      "Few-shot examples anchor formatting and edge-case behavior better than abstract rules alone.",
      "Structured output schemas constrain responses into valid JSON for downstream Python code.",
    ],
    pythonSnippet: `system_prompt = """
You are strictly a Generative AI tutor.
Respond with JSON matching: {answer, followUps}.
"""`,
    askPrompt: "Teach me practical Prompt Engineering techniques: System Prompts, Few-shot, and Structured JSON outputs.",
  },
  {
    id: "diffusion-image-gen",
    index: "05",
    title: "Diffusion & Image Gen",
    category: "Latent Space · Denoising",
    summary:
      "Discover how image generators learn to reverse Gaussian noise guided by text embeddings.",
    howItsBuilt: [
      "Forward process gradually adds Gaussian noise to training images until only static remains.",
      "A U-Net or Diffusion Transformer predicts and subtracts noise step by step in compressed latent space.",
      "Cross-attention injects text prompt embeddings at each denoising step so pixels match the description.",
    ],
    pythonSnippet: `# Conceptual denoising loop
latent = sample_random_gaussian_noise()
for t in reversed(timesteps):
    predicted_noise = unet(latent, t, text_embedding)
    latent = scheduler.step(predicted_noise, t, latent)`,
    askPrompt: "How do diffusion models work, and what is the role of latent space and text conditioning?",
  },
  {
    id: "rag-multimodal",
    index: "06",
    title: "RAG & Multimodal AI",
    category: "Retrieval · Grounding",
    summary:
      "Ground LLMs in up-to-date private documents and combine text, images, and audio in unified workflows.",
    howItsBuilt: [
      "Ingestion chunks documents, generates dense embedding vectors, and indexes them in a vector store.",
      "At query time, cosine similarity retrieves top-K relevant passages to inject into the model context.",
      "Multimodal encoders project images and audio into the same token space so one model reasons across modalities.",
    ],
    pythonSnippet: `# Minimal RAG query pattern
query_vec = embed(user_question)
docs = vector_db.similarity_search(query_vec, k=4)
prompt = f"Context:\\n{docs}\\n\\nQuestion: {user_question}"`,
    askPrompt: "Explain how a complete RAG pipeline is built in Python from chunking to grounded generation.",
  },
];

export const QUIZ_QUESTIONS: QuizQuestion[] = [
  {
    id: "q1",
    topic: "Tokenization",
    question: "Why do Large Language Models split text into subword tokens instead of whole words or single letters?",
    options: [
      "To balance vocabulary size with sequence length so rare words can still be represented",
      "Because Python strings cannot hold spaces or punctuation marks",
      "To encrypt user messages before sending them to a database",
      "Because GPUs can only process exactly 100 characters at a time",
    ],
    correctIndex: 0,
    explanation:
      "Subword tokenization (like BPE) keeps the vocabulary compact while handling unseen or compound words without exploding sequence length.",
    followUpPrompt: "Why do LLMs use subword tokenization like BPE instead of splitting by whole words or characters?",
  },
  {
    id: "q2",
    topic: "RAG Architecture",
    question: "What problem does Retrieval-Augmented Generation (RAG) primarily solve?",
    options: [
      "It trains a brand-new GPU cluster from scratch for every query",
      "It grounds LLM answers in fresh or private external documents to reduce hallucinations",
      "It removes the need for a tokenizer inside Transformer models",
      "It compresses PNG images into vector embeddings",
    ],
    correctIndex: 1,
    explanation:
      "RAG retrieves relevant passages from a vector database at runtime and injects them into the prompt, keeping answers accurate and citeable without retraining weights.",
    followUpPrompt: "How does RAG reduce hallucinations compared to relying only on an LLM's training weights?",
  },
  {
    id: "q3",
    topic: "Model Training",
    question: "In the LLM training pipeline, what is the main goal of RLHF or DPO after pre-training?",
    options: [
      "Converting Python source code into machine assembly",
      "Aligning the model's tone, helpfulness, and safety with human preferences",
      "Deleting all punctuation tokens from the vocabulary",
      "Increasing the internet bandwidth of the API server",
    ],
    correctIndex: 1,
    explanation:
      "Pre-training teaches raw next-token prediction; alignment stages like SFT and RLHF/DPO teach the model to follow instructions safely and helpfully.",
    followUpPrompt: "What is the difference between Pre-training, Supervised Fine-Tuning (SFT), and RLHF/DPO?",
  },
  {
    id: "q4",
    topic: "AI Security & Guardrails",
    question: "Why should API keys like GEMINI_API_KEY and GROQ_API_KEY live only on the backend server?",
    options: [
      "Browser JavaScript runs too slowly to read environment variables",
      "Anything sent to the browser can be inspected by any user and abused against your quota",
      "FastAPI refuses to serve HTML files if an API key is missing from CSS",
      "JSON responses cannot include strings longer than 16 characters",
    ],
    correctIndex: 1,
    explanation:
      "Client-side code is completely visible in browser DevTools. Keeping secrets on the server protects your billing, quotas, and rate limits.",
    followUpPrompt: "How do Python backends protect API keys and defend against prompt injection in GenAI apps?",
  },
  {
    id: "q5",
    topic: "Diffusion Models",
    question: "How do text-to-image Diffusion models actually create an image?",
    options: [
      "By searching Google Images and cropping parts together",
      "By iteratively removing predicted noise from a random latent tensor guided by text embeddings",
      "By writing SVG polygons one line at a time using SQL queries",
      "By training a separate neural network for each pixel in the image",
    ],
    correctIndex: 1,
    explanation:
      "Diffusion models start from random Gaussian noise and run a learned denoising network across multiple steps conditioned on your prompt.",
    followUpPrompt: "Walk me through the forward and reverse denoising steps in a Diffusion model.",
  },
];
