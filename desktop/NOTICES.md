# Nova Desktop 2.0 speech components

This build is for personal use. The Hindi voice model card identifies a noncommercial dataset. See the bundled model cards before redistributing voice assets.

- Whisper small multilingual, quantized by the whisper.cpp project. The MIT license files for Whisper and whisper.cpp are in runtime/. Sources at https://github.com/openai/whisper and https://github.com/ggml-org/whisper.cpp/tree/v1.8.2
- llama.cpp b6500 (MIT) from https://github.com/ggml-org/llama.cpp/tree/b6500. Optional offline chat weights are Qwen3-1.7B Q4_K_M from https://huggingface.co/unsloth/Qwen3-1.7B-GGUF (Apache 2.0). See runtime/sherpa-onnx.txt for the Apache 2.0 license.
- sherpa-onnx 1.13.8, Apache 2.0. The keyword model is the GigaSpeech Zipformer 3.3M. Sources at https://github.com/k2-fsa/sherpa-onnx/tree/v1.13.8. Runtime components include ONNX Runtime and eSpeak NG. Source for the phonemizer is available at https://github.com/espeak-ng/espeak-ng. License texts are in runtime.
- The two Piper voice packs are unmodified int8 distributions from https://github.com/k2-fsa/sherpa-onnx/releases/tag/tts-models. LJ Speech is the English dataset. Hindi Priyamvada was trained by PravalX on AI4Bharat data, credited under https://creativecommons.org/licenses/by-nc-sa/4.0/. See the original MODEL_CARD files in the two voice directories.
- The Microsoft Visual C++ redistributable retains its own license and installer.
