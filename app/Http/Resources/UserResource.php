<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class UserResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'email' => $this->email,
            'role' => $this->role,
            'collection_meta' => $this->whenPivotLoaded('media_user', function () {
                return [
                    'collection_status' => $this->pivot->collection_status,
                    'progress' => $this->pivot->progress,
                    'user_rating' => $this->pivot->user_rating,
                ];
            }),
            'collection' => MediaResource::collection($this->whenLoaded('media')),
            'created_at' => $this->created_at,
            'updated_at' => $this->updated_at,
        ];
    }
}
