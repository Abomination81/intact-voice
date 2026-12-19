# Model licence record

Checked October 5, 2026 against the pinned upstream model cards. This is a record of published licensing, not a claim about model quality, training-data rights or third-party endorsements.

| Component | Pinned revision | Published licence | Primary source |
| --- | --- | --- | --- |
| Humanizer | `4845f89d6750e5baac7baa644a7ffedc3a86b969` | Apache 2.0 | [Pinned model card](https://huggingface.co/jialinyyzz/humanizer/blob/4845f89d6750e5baac7baa644a7ffedc3a86b969/README.md), [LICENSE](https://huggingface.co/jialinyyzz/humanizer/blob/4845f89d6750e5baac7baa644a7ffedc3a86b969/LICENSE), [NOTICE](https://huggingface.co/jialinyyzz/humanizer/blob/4845f89d6750e5baac7baa644a7ffedc3a86b969/NOTICE) |
| Humanizer base: Google Gemma 4 12B | Base identified by the pinned humanizer card | Apache 2.0 | [Google model card](https://huggingface.co/google/gemma-4-12B), [Google's licence](https://ai.google.dev/gemma/docs/gemma_4_license) |
| MELD | `8990324abd92e1fa17072f6887ea1e5c1cef5abc` | MIT | [Pinned model card](https://huggingface.co/anon-review-meld-2026/meld/blob/8990324abd92e1fa17072f6887ea1e5c1cef5abc/README.md) |
| Vanguard | `823061be63b90f2b42f64ac1e1f82772e872533b` | MIT | [Pinned model card](https://huggingface.co/ShantanuT01/vanguard-ai-text-detector/blob/823061be63b90f2b42f64ac1e1f82772e872533b/README.md) |
| Desklib | `5fdea974cd4287c61674951ec78803aa274e2fb7` | MIT | [Pinned model card](https://huggingface.co/desklib/ai-text-detector-v1.01/blob/5fdea974cd4287c61674951ec78803aa274e2fb7/README.md) |

The humanizer and its named base publish Apache 2.0, rather than older Gemma terms. Preserve the licence, copyright and NOTICE files when copying or distributing model files, including on rented infrastructure. The approved fetch command stores the humanizer notices in `/models/licenses/humanizer` and retains available detector licence/NOTICE/model-card files in their pinned snapshots. No model weights were downloaded or loaded for this check.

Before distributing a public container containing weights, confirm inherited detector-base notices (Ettin, ModernBERT and DeBERTa) are included, and retain notices for llama.cpp, PyTorch and other packaged dependencies. The deployed worker images must be pinned and tested on the actual RTX 5090 before claiming hardware compatibility or performance.
