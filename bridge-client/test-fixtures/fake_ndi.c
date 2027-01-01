/* A stand-in for the NDI Runtime, for tests only. It is not NDI: it sends nothing.
 *
 * The Bridge loads it like the real library (TALKTOME_NDI_RUNTIME). It checks what
 * every call gets against the public NDI SDK documentation and writes it down, one
 * line for each call, into the file named by FAKE_NDI_LOG.
 *
 *   cc -shared -fPIC -pthread -o libfake_ndi.so fake_ndi.c
 *
 * -DWITHOUT_VIDEO leaves out the call for pictures, like a library that lacks it.
 * FAKE_NDI_PICTURES=<directory> also keeps the newest picture of every source (as
 * <source>.uyvy) and all sound (as <source>.f32, two planes for each call).
 * FAKE_NDI_VIDEO_MS=<n> makes every picture take that long, as on a busy computer.
 *
 * The declarations are written from the documentation of NDIlib_send_create_t,
 * NDIlib_video_frame_v2_t and NDIlib_audio_frame_v3_t. The C compiler lays them
 * out, so a mistake in the Rust declarations shows as wrong values here.
 */
#include <pthread.h>
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>

typedef struct {
    const char *ndi_name;
    const char *groups;
    bool clock_video, clock_audio;
} send_create_t;

typedef struct {
    const char *ndi_name;
    const char *url_address;
} source_t;

typedef struct {
    int xres, yres;
    int fourcc;
    int frame_rate_n, frame_rate_d;
    float picture_aspect_ratio;
    int frame_format_type;
    int64_t timecode;
    uint8_t *data;
    int line_stride_in_bytes;
    const char *metadata;
    int64_t timestamp;
} video_frame_v2_t;

typedef struct {
    int sample_rate, channels, samples;
    int64_t timecode;
    int fourcc;
    uint8_t *data;
    int channel_stride_in_bytes;
    const char *metadata;
    int64_t timestamp;
} audio_frame_v3_t;

#if UINTPTR_MAX > 0xffffffffu
/* The layout of the SDK on 64-bit macOS, Windows and Linux. */
_Static_assert(sizeof(video_frame_v2_t) == 72 && offsetof(video_frame_v2_t, timecode) == 32, "video");
_Static_assert(offsetof(video_frame_v2_t, data) == 40 && offsetof(video_frame_v2_t, metadata) == 56, "video");
_Static_assert(sizeof(audio_frame_v3_t) == 64 && offsetof(audio_frame_v3_t, data) == 32, "audio");
_Static_assert(sizeof(send_create_t) == 24 && offsetof(send_create_t, clock_audio) == 17, "create");
#endif

#define KIND_VIDEO 0
#define KIND_AUDIO 1
#define MAGIC 0x4e444921

typedef struct {
    int magic;
    char name[200];
    source_t source;
    bool clock_audio;
    int64_t audio_due;
    int in_call[2]; /* calls of each kind that run now */
    int calls[2];
    FILE *sound;
} sender_t;

static pthread_mutex_t lock = PTHREAD_MUTEX_INITIALIZER;
static FILE *out;
static int senders, pictures_ms;
static const char *directory;

static int64_t clock_ns(clockid_t clock) {
    struct timespec t;
    clock_gettime(clock, &t);
    return (int64_t)t.tv_sec * 1000000000 + t.tv_nsec;
}

static void wait_ns(int64_t ns) {
    struct timespec t = {ns / 1000000000, ns % 1000000000};
    if (ns > 0) nanosleep(&t, NULL);
}

static void fail(const char *what) {
    pthread_mutex_lock(&lock);
    if (out) fprintf(out, "ERROR %s\n", what);
    pthread_mutex_unlock(&lock);
}

/* Two sound calls or two picture calls at once, or a call for a destroyed
 * sender, are mistakes of the caller. Sound and picture at once are fine. */
static bool enter(sender_t *s, int kind) {
    pthread_mutex_lock(&lock);
    bool good = s && s->magic == MAGIC && s->in_call[kind] == 0;
    if (s && s->magic == MAGIC) s->in_call[kind]++;
    pthread_mutex_unlock(&lock);
    if (!good) fail("call on a sender that is destroyed or busy");
    return good;
}
static void leave(sender_t *s, int kind) {
    pthread_mutex_lock(&lock);
    s->in_call[kind]--;
    s->calls[kind]++;
    pthread_mutex_unlock(&lock);
}

bool NDIlib_initialize(void) {
    const char *file = getenv("FAKE_NDI_LOG");
    out = file ? fopen(file, "a") : NULL;
    if (out) setvbuf(out, NULL, _IOLBF, 0);
    directory = getenv("FAKE_NDI_PICTURES");
    const char *ms = getenv("FAKE_NDI_VIDEO_MS");
    pictures_ms = ms ? atoi(ms) : 0;
    return true;
}
const char *NDIlib_version(void) { return "Fake NDI for tests"; }

/* Nothing to receive. */
void *NDIlib_find_create_v2(const void *settings) { (void)settings; return &lock; }
void NDIlib_find_destroy(void *finder) { (void)finder; }
bool NDIlib_find_wait_for_sources(void *finder, uint32_t ms) { (void)finder; (void)ms; return false; }
const source_t *NDIlib_find_get_current_sources(void *finder, uint32_t *count) { (void)finder; *count = 0; return NULL; }
void *NDIlib_recv_create_v3(const void *settings) { (void)settings; return NULL; }
void NDIlib_recv_destroy(void *receiver) { (void)receiver; }
int NDIlib_recv_capture_v3(void *r, void *v, void *a, void *m, uint32_t ms) { (void)r; (void)v; (void)a; (void)m; (void)ms; return 0; }
void NDIlib_recv_free_audio_v3(void *r, const void *f) { (void)r; (void)f; }
void NDIlib_recv_free_video_v2(void *r, const void *f) { (void)r; (void)f; }

void *NDIlib_send_create(const send_create_t *settings) {
    sender_t *s = calloc(1, sizeof *s);
    if (!s || !settings || !settings->ndi_name) return NULL;
    s->magic = MAGIC;
    snprintf(s->name, sizeof s->name, "%s", settings->ndi_name);
    s->source.ndi_name = s->name;
    s->clock_audio = settings->clock_audio;
    if (directory) {
        char path[600];
        snprintf(path, sizeof path, "%s/%s.f32", directory, s->name);
        s->sound = fopen(path, "ab");
    }
    pthread_mutex_lock(&lock);
    senders++;
    if (out)
        fprintf(out, "create name=\"%s\" groups=%s clock_video=%d clock_audio=%d senders=%d\n", s->name,
            settings->groups ? settings->groups : "-", settings->clock_video, settings->clock_audio, senders);
    pthread_mutex_unlock(&lock);
    return s;
}

const source_t *NDIlib_send_get_source_name(sender_t *s) { return &s->source; }

void NDIlib_send_destroy(sender_t *s) {
    pthread_mutex_lock(&lock);
    bool good = s && s->magic == MAGIC && s->in_call[0] == 0 && s->in_call[1] == 0;
    if (good) {
        senders--;
        if (out)
            fprintf(out, "destroy name=\"%s\" video=%d audio=%d senders=%d\n", s->name, s->calls[KIND_VIDEO],
                s->calls[KIND_AUDIO], senders);
        s->magic = 0; /* kept, so that a later call is noticed */
        if (s->sound) fclose(s->sound);
    }
    pthread_mutex_unlock(&lock);
    if (!good) fail("destroy during a call, or twice");
}

static void fourcc_text(int fourcc, char text[5]) {
    for (int i = 0; i < 4; i++) text[i] = (char)(fourcc >> (8 * i));
    text[4] = 0;
}

#ifndef WITHOUT_VIDEO
void NDIlib_send_send_video_v2(sender_t *s, const video_frame_v2_t *f) {
    if (!enter(s, KIND_VIDEO)) return;
    int64_t began = clock_ns(CLOCK_REALTIME);
    /* The mean luma of a grid of 16x9 fields shows what the picture is. Reading
     * all of it also finds a buffer that is too short (valgrind, sanitizers). */
    unsigned grid[9][16] = {{0}};
    size_t size = 0;
    if (f->data && f->line_stride_in_bytes >= f->xres * 2 && f->xres >= 16 && f->yres >= 9) {
        size = (size_t)f->line_stride_in_bytes * f->yres;
        for (int y = 0; y < f->yres; y++)
            for (int x = 0; x < f->xres; x += 4)
                grid[y * 9 / f->yres][x * 16 / f->xres] += f->data[(size_t)y * f->line_stride_in_bytes + 2 * x + 1];
    }
    unsigned per_field = size ? (unsigned)((f->xres / 4) * f->yres / 144) : 1;
    wait_ns((int64_t)pictures_ms * 1000000);
    char fourcc[5];
    fourcc_text(f->fourcc, fourcc);
    pthread_mutex_lock(&lock);
    if (out) {
        fprintf(out,
            "video name=\"%s\" at=%lld size=%dx%d fourcc=%s rate=%d/%d aspect=%g format=%d timecode=%s stride=%d "
            "metadata=%s timestamp=%lld thread=%lx luma=",
            s->name, (long long)began, f->xres, f->yres, fourcc, f->frame_rate_n, f->frame_rate_d,
            f->picture_aspect_ratio, f->frame_format_type, f->timecode == INT64_MAX ? "synthesize" : "set",
            f->line_stride_in_bytes, f->metadata ? "set" : "-", (long long)f->timestamp,
            (unsigned long)pthread_self());
        for (int y = 0; y < 9; y++)
            for (int x = 0; x < 16; x++) fprintf(out, "%02x", grid[y][x] / per_field & 255);
        fputc('\n', out);
    }
    pthread_mutex_unlock(&lock);
    if (directory && size && s->calls[KIND_VIDEO] % 5 == 0) {
        char path[600], last[600];
        snprintf(path, sizeof path, "%s/%s.part", directory, s->name);
        snprintf(last, sizeof last, "%s/%s.uyvy", directory, s->name);
        FILE *file = fopen(path, "wb");
        if (file) {
            fwrite(f->data, 1, size, file);
            fclose(file);
            rename(path, last);
        }
    }
    leave(s, KIND_VIDEO);
}
#endif

void NDIlib_send_send_audio_v3(sender_t *s, const audio_frame_v3_t *f) {
    if (!enter(s, KIND_AUDIO)) return;
    int64_t began = clock_ns(CLOCK_REALTIME);
    float peak = 0;
    for (int c = 0; c < f->channels; c++) {
        const float *plane = (const float *)(f->data + (size_t)c * f->channel_stride_in_bytes);
        for (int i = 0; i < f->samples; i++) {
            float value = plane[i] < 0 ? -plane[i] : plane[i];
            if (value > peak) peak = value;
        }
    }
    char fourcc[5];
    fourcc_text(f->fourcc, fourcc);
    pthread_mutex_lock(&lock);
    if (out)
        fprintf(out,
            "audio name=\"%s\" at=%lld rate=%d channels=%d samples=%d fourcc=%s stride=%d timecode=%s thread=%lx "
            "peak=%.4f\n",
            s->name, (long long)began, f->sample_rate, f->channels, f->samples, fourcc, f->channel_stride_in_bytes,
            f->timecode == INT64_MAX ? "synthesize" : "set", (unsigned long)pthread_self(), peak);
    if (s->sound) fwrite(f->data, 4, (size_t)f->channels * f->samples, s->sound);
    pthread_mutex_unlock(&lock);
    if (s->clock_audio && f->sample_rate > 0) {
        /* "Clocked": returns when it is time for the next block. */
        int64_t now = clock_ns(CLOCK_MONOTONIC);
        if (s->audio_due < now - 100000000) s->audio_due = now;
        s->audio_due += (int64_t)f->samples * 1000000000 / f->sample_rate;
        wait_ns(s->audio_due - now);
    }
    leave(s, KIND_AUDIO);
}
