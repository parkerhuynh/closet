# The photo models

## Type and pattern

`clothes.onnx` is the image half of [Marqo-FashionCLIP](https://github.com/marqo-ai/marqo-FashionCLIP), copyright Marqo, under the Apache License 2.0 (see `LICENSE`). It was trained by Marqo on shop photos and descriptions. Nothing here is trained on your clothes.

Changed from the original: converted from the published [PyTorch weights](https://marqo-gcl-public.s3.us-west-2.amazonaws.com/marqo-fashionCLIP/marqo_fashionCLIP.pt) (SHA-256 `658290fc638f71abdf1059ae71f51170777d518ec3b37d34a57dd4fc5f50af71`) to ONNX, with its weights stored in 4 bits so it takes 54 MB.

`labels.json` holds what the text half of the same model makes of phrases such as "a photo of a knit cardigan", averaged for each type and pattern in the app. A photo gets the type whose phrases sit closest to it.

On the 713 test and validation photos of the [clothing dataset](https://github.com/alexeygrigorev/clothing-dataset-small), which people took of their own clothes, the type fell in the right one of ten broad groups (shoes, pants, long sleeves and so on) for about 94%. The exact type within a group is right less often.

## Background removal

`cutout.onnx` is IS-Net from [DIS](https://github.com/xuebinqin/DIS) by Xuebin Qin and others, under the Apache License 2.0 (see `LICENSE`). It finds the main thing in a photo, whatever it is.

Changed from the original: taken from the ONNX copy that [rembg](https://github.com/danielgatis/rembg/releases/tag/v0.0.0) publishes (`isnet-general-use.onnx`), its weights stored in 16 bits so it takes 91 MB, and its extra outputs removed. On six test photos the masks differed from the original's by at most 2 steps out of 255.

It can leave a hanger in, or keep a bit of backdrop between a sleeve and the body.
