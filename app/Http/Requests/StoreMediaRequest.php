<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreMediaRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'title' => ['required', 'string', 'max:255', 'unique:media,title'],
            'type' => ['required', 'string', 'in:anime,drama,light_novel,manga'],
            'genre' => ['required', 'string', 'max:255'],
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
            'title.required' => 'Judul media wajib diisi.',
            'title.unique' => 'Judul media sudah terdaftar di katalog FlipPlay.',
            'type.required' => 'Jenis media wajib diisi.',
            'type.in' => 'Jenis media harus salah satu dari: anime, drama, light_novel, manga.',
        ];
    }
}
