<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\Storage;

class MediaResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'title' => $this->title,
            'type' => $this->type,
            'genre' => $this->genre,
            'release_year' => $this->release_year,
            'total_episodes_or_chapters' => $this->total_episodes_or_chapters,
            'status' => $this->status,
            'rating' => $this->rating,
            'synopsis' => $this->synopsis,
            'thumbnail_url' => $this->thumbnail_path
                ? Storage::disk('public')->url($this->thumbnail_path)
                : null,
            'user_collection' => $this->whenPivotLoaded('media_user', function () {
                return [
                    'collection_status' => $this->pivot->collection_status,
                    'progress' => $this->pivot->progress,
                    'user_rating' => $this->pivot->user_rating,
                ];
            }),
            'collected_by_users' => UserResource::collection($this->whenLoaded('users')),
            'created_at' => $this->created_at,
            'updated_at' => $this->updated_at,
        ];
    }
}
