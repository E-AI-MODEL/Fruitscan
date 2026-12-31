# Camera and product scan ownership

This change isolates the camera lifecycle and product lookup findings from the wider PR #10/#11 research. It retains the current production classifier, thresholds, reference geometry and visualization. It does not activate the experimental contour or instance recognition paths or distribute research weights.

The frame owner includes source, product mode and pause generations. Pending results cannot change a different scan. Camera-origin product requests are invalidated on pause; a manually entered barcode remains independent of the camera. The frame clock checks fresh camera evidence after a resume instead of treating a changing playback clock as proof of new pixels.

Validation uses the existing application with controllable model/camera and native barcode decoder stand-ins. They are lifecycle tests, not measurements of recognition accuracy or physical-phone performance. The same product-mode test against unmodified main (458bdf45) fails on the stale live result and fails to requeue the photo detection. The candidate passes these cases. No new model assets are included.

## Integration after PR #11

The integrated research branch retains the production pause barrier: neither the camera snapshot nor geometry refresh advances before a new post-resume picture has been observed. The independent native barcode test remains alongside the worker-path test; both are included in CI. The per-instance and adaptive research paths remain loopback-only, and `public/research-weights/` is excluded. Production still uses the shipped detector and verified model lock. This integration does not claim that experimental recognition accuracy, phone performance or model redistribution rights have been resolved.
