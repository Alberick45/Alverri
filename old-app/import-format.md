# alverri-import.zip (version 1)
- manifest.json
- files/<item id>.<extension>   (binaries, never base64 inside JSON)

```json
{
  "version": 1,
  "source_app": "research-knowledge-vault",
  "exported_at": "ISO 8601",
  "topics": [{"id": "", "title": "", "parent_ids": []}],
  "items": [{
    "id": "", "topic_id": null,
    "type": "link|image|video|audio|document|note|discovery|source",
    "title": "", "body": "", "url": null, "file": null,
    "tags": [], "status": null, "created_at": null,
    "related_ids": [], "extra": {}
  }]
}
```
Unknown fields go in "extra" so nothing is lost. "file" is a path inside the zip.
