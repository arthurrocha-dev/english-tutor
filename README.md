# English Tutor

Conversa por voz com um tutor de idiomas (inglês, espanhol, francês, italiano, alemão e chinês) (Claude) para uso pessoal: avaliação inicial de nível e meta, plano de atividades, correções na tela e voz local gratuita (vozes Piper + escuta Whisper pelo sherpa-onnx, rodando neste computador) ou ElevenLabs, à escolha nas configurações.

## Configurar

1. `cp .env.example .env`. A voz local não precisa de chave; na primeira vez ela baixa para `models/` o modelo de escuta (200 MB) e a voz de cada idioma usado (65 MB). Preencha `ELEVENLABS_API_KEY` só se quiser usar o ElevenLabs.
2. Claude, um dos dois modos (o servidor escolhe sozinho):
   - **CLI local (padrão sem chave):** usa o `claude` (Claude Code) já logado na sua assinatura. Se você usa perfis, aponte `CLAUDE_HOME` no `.env` para a pasta do perfil.
   - **API:** preencha `ANTHROPIC_API_KEY` no `.env` com uma chave do Claude Console.
   Para forçar um modo, defina `TUTOR_BACKEND=cli` ou `TUTOR_BACKEND=api`.
3. `npm install`

## Rodar

```
npm start        # http://localhost:5177
npm run dev      # com recarga automática
```

Use no Chrome ou Firefox. Segure o botão ou a barra de espaço para falar e solte para enviar.

## Como funciona

- `src/server.ts`: servidor local (só em 127.0.0.1) que guarda as chaves e expõe `/api/stt`, `/api/chat`, `/api/corrections`, `/api/assess` e `/api/tts`.
- `src/llm.ts`: acesso ao Claude, pela API ou pelo CLI local.
- `src/prompts.ts`: instruções do tutor, da avaliação e das correções.
- `public/`: interface (HTML, CSS e JS sem etapa de build).
- `data/profile.json`: seu nível, meta e atividades, gerados pela avaliação inicial.
