# Generated Media (covers, scene images, videos)

All generated media is kept in git, so a new AWS account never needs Bedrock to
show it. Bedrock is only used to make **new** media.

## Where things live

| What | Git (source of truth) | S3 key in `germantrainer-v2-media-<ACCOUNT>` | DynamoDB field |
|---|---|---|---|
| Segment audio | `data/s3-media/content/<id>/seg-<n>.mp3` | `content/<id>/seg-<n>.mp3` | none (key by convention) |
| Lesson cover | `data/s3-media/covers/<id>.jpg` | `covers/<id>.jpg` | `CONTENT#<id>` / `META` → `coverImageUrl` |
| Lesson loop video | `data/s3-media/video/<id>.mp4` | `video/<id>.mp4` | `CONTENT#<id>` / `META` → `videoUrl` |
| Sentence scene | `data/s3-media/scenes/<id>/seg-<n>.jpg` | `scenes/<id>/seg-<n>.jpg` | `CONTENT#<id>` / `SEG#<n>` → `imageUrl` |
| Prompts | `data/media-prompts.json` | — | — |

- Binaries are in **Git LFS** (`.gitattributes`: `data/**/*.jpg`, `*.mp4`, `*.mp3`).
- DynamoDB stores the **S3 key**, never a URL. `content-list` and `content-get`
  presign it on every request.
- The player shows, in order: the sentence scene → the lesson video → the cover.
- `data/media-prompts.json` holds every prompt: the cover idea, the per-lesson
  `scenes.cast` line and one `scenes.scenes[n]` moment per sentence. Any file can
  be regenerated from it.

## Rebuild into a new AWS account (no Bedrock calls)

Nothing extra to run: `scripts/migrate-restore.py` (runbook Step 7) calls
`scripts/sync-media.py`, which uploads every file in `data/s3-media/` the bucket
does not have yet, and then `generate-media.py --publish` and
`generate-media.py --scenes all --publish`, which only set the DynamoDB keys. To
do it by hand:

```bash
AWS_PROFILE=<profile> python3 scripts/sync-media.py
AWS_PROFILE=<profile> python3 scripts/generate-media.py --publish
AWS_PROFILE=<profile> python3 scripts/generate-media.py --scenes all --publish
```

The media bucket is **not** in `migration-export/` (it would copy ~400 MB of
binaries into plain git). `migrate-export.py` skips it on purpose.

## Make new media

```bash
python3 scripts/generate-media.py --all             # covers for every lesson (+ prompts)
python3 scripts/generate-media.py --scenes all      # one image per sentence (+ plans)
python3 scripts/generate-media.py --scenes <id> ... # only some lessons
python3 scripts/generate-media.py                   # videos for items with a "video" prompt
```

Files that already exist are skipped and Ray2 jobs still running are reused, so a
re-run never pays twice. Commit `data/` afterwards.

| Step | Model | Region |
|---|---|---|
| Write prompts / plan scenes | `us.anthropic.claude-haiku-4-5-20251001-v1:0` | us-east-1 |
| Images | `stability.sd3-5-large-v1:0` | us-west-2 |
| Videos | `luma.ray-v2:0` (5 s, 540p, loop) | us-west-2, async → `germantrainer-genmedia-<ACCOUNT>-usw2` |

## Pitfalls (seen 2026-12-07/08 on account 191370195218)

| Pitfall | Effect | Handling |
|---|---|---|
| SD3.5 Large and Stable Image Core are `LEGACY` | AWS can retire them, or refuse them on a new account | Media is in git, so rebuilds do not need them. For new media, check `aws bedrock list-foundation-models --region us-west-2` first |
| Titan Image v1 and Nova Canvas/Reel are not offered | Old `image-generator.ts` / `thumbnail.ts` code fails | Use `generate-media.py` |
| Ray2 allows **1 concurrent job** per account | A second `StartAsyncInvoke` is throttled | The script runs videos one at a time (~1-1.5 min each) |
| Ray2 runs only in us-west-2 and writes to S3 | The output bucket must be in us-west-2 | The script creates a private bucket there |
| SD3.5 Large quota is 15 requests/min | Bulk runs throttle | 3 workers plus back-off; ~2 h for 1,756 scenes |
| Separate prompts per sentence draw different people | Scenes do not look like one story | Claude writes one `cast` line per lesson; every scene prompt starts with it |
| Abstract sentences | The picture fits loosely | Claude turns each into a concrete moment; regenerate one by deleting its file and re-running |
| Raw PNGs are 1.3-3 MB | LFS fills fast | Saved as 1280 px JPEG, q82 (~100-250 KB) |
| SD3.5 content filter (7 of 1,756 scenes) | `finish_reasons` "Filter reason: prompt" or "output image"; the file is skipped and the run continues | Rewrite the scene or `cast` line in plain words (ages of children, "waist-deep", "striking", "dramatically" tripped it), then re-run `--scenes <id>`; only missing files are made |
| Agent sessions may not upload local files to S3 (Kiro Crew policy, 2026-12-08) | Generated files stay local until a person uploads them | The agent writes files and DynamoDB keys; you run `scripts/sync-media.py` |
| ImageMagick `montage` with a file list | The last file is taken as the output and overwritten | Always pass an explicit output path |

Approximate list prices (verify on the Bedrock pricing page): SD3.5 Large
~$0.08/image, Ray2 540p ~$0.75/second.
