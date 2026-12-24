<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreMediaRequest;
use App\Http\Requests\UpdateMediaRequest;
use App\Http\Resources\MediaResource;
use App\Models\Media;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use RuntimeException;

class MediaController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $query = Media::query();

        $keyword = $request->query('search') ?? $request->query('title');
        if (! empty($keyword)) {
            $query->where('title', 'like', '%'.$keyword.'%');
        }

        $media = $query->latest()->get();

        return response()->json([
            'message' => 'Daftar katalog media FlipPlay.',
            'data' => MediaResource::collection($media),
        ]);
    }

    public function store(StoreMediaRequest $request): JsonResponse
    {
        $validated = $request->validated();
        unset($validated['thumbnail']);

        $media = Media::create($validated);
        $this->storeThumbnail($request, $media);

        return response()->json([
            'message' => 'Media berhasil ditambahkan ke katalog.',
            'data' => new MediaResource($media),
        ], 201);
    }

    public function show(Media $medium): JsonResponse
    {
        $medium->load('users');

        return response()->json([
            'message' => 'Detail media FlipPlay.',
            'data' => new MediaResource($medium),
        ]);
    }

    public function update(UpdateMediaRequest $request, Media $medium): JsonResponse
    {
        $validated = $request->validated();
        unset($validated['thumbnail']);
        $medium->update($validated);
        $this->storeThumbnail($request, $medium);

        return response()->json([
            'message' => 'Data media berhasil diperbarui.',
            'data' => new MediaResource($medium),
        ]);
    }

    public function destroy(Media $medium): JsonResponse
    {
        if ($medium->thumbnail_path && ! Storage::disk('public')->delete($medium->thumbnail_path)) {
            throw new RuntimeException('Thumbnail gagal dihapus dari disk public.');
        }

        $medium->delete();

        return response()->json([
            'message' => 'Media berhasil dihapus dari katalog.',
        ]);
    }

    private function storeThumbnail(Request $request, Media $media): void
    {
        if (! $request->hasFile('thumbnail')) {
            return;
        }

        $previousPath = $media->thumbnail_path;
        $path = $request->file('thumbnail')->storePublicly('thumbnails', 'public');

        if ($path === false) {
            throw new RuntimeException('Thumbnail gagal disimpan pada disk public.');
        }

        $media->update(['thumbnail_path' => $path]);

        if ($previousPath) {
            if (! Storage::disk('public')->delete($previousPath)) {
                throw new RuntimeException('Thumbnail lama gagal dihapus dari disk public.');
            }
        }
    }
}
