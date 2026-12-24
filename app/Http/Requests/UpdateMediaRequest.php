<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateMediaRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $media = $this->route('medium') ?? $this->route('media');
        $mediaId = is_object($media) ? $media->id : $media;

        return [
            'title' => ['sometimes', 'required', 'string', 'max:255', Rule::unique('media', 'title')->ignore($mediaId)],
            'type' => ['sometimes', 'required', 'string', 'in:anime,drama,light_novel,manga'],
            'genre' => ['sometimes', 'required', 'string', 'max:255'],
            'release_year' => ['nullable', 'integer', 'min:1900', 'max:2100'],
            'total_episodes_or_chapters' => ['nullable', 'integer', 'min:0'],
            'status' => ['nullable', 'string', 'in:ongoing,completed,upcoming'],
            'rating' => ['nullable', 'numeric', 'min:0', 'max:10'],
            'synopsis' => ['nullable', 'string'],
            'thumbnail' => ['sometimes', 'image', 'mimes:jpg,jpeg,png,webp', 'max:2048'],
        ];
    }

    public function messages(): array
    {
        return [
            'title.required' => 'Judul media tidak boleh kosong.',
            'title.unique' => 'Judul media sudah digunakan oleh data lain.',
            'type.in' => 'Jenis media harus salah satu dari: anime, drama, light_novel, manga.',
        ];
    }
}
