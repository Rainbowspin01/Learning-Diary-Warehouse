import ollama from 'ollama';
//工具函数（辅助函数）
function splitText(text, chunkSize = 300, overlap = 50) {
    const chunks = [];
    let i = 0;
    // 从文本的开头开始切割
    while (i < text.length) {
        const chunk = text.slice(i, i + chunkSize);
        chunks.push(chunk);
        i += chunkSize - overlap;
    }
    return chunks;
}


function getEmbedding(text) {
    return ollama.embeddings({
        model: 'nomic-embed-text:latest',
        prompt: text
    })
}
//异步函数，用于获取文本的嵌入向量
export async function getEmbeddings(text) {
  // 对文本进行切割
  const chunks = splitText(text)  // ['xxx', 'yyy', 'zzz']
  const embeddings = await Promise.all(chunks.map((chunk) => getEmbedding(chunk)))
  // console.log(embeddings);
  return embeddings.map((embedding, index) => ({
    vector: embedding.embedding,
    metadata: { text: chunks[index] }
  }))
}

export async function getVector(text){
    return (await getEmbedding(text)).embedding;
}
