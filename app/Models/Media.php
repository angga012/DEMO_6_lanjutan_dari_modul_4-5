<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;

class Media extends Model
{
    use HasFactory;

    /**
     * Kolom yang diizinkan untuk mass assignment pada katalog FlipPlay.
     *
     * @var list<string>
     */
    protected $fillable = [
        'title',
        'type',
        'genre',
        'release_year',
        'total_episodes_or_chapters',
        'status',
        'rating',
        'synopsis',
        'thumbnail_path',
    ];

    /**
     * Casting tipe data atribut model.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'release_year' => 'integer',
            'total_episodes_or_chapters' => 'integer',
            'rating' => 'decimal:2',
        ];
    }

    /**
     * Pengguna yang menyimpan media ini ke koleksi/watchlist FlipPlay.
     */
    public function users(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'media_user')
            ->withPivot(['collection_status', 'progress', 'user_rating'])
            ->withTimestamps();
    }
}
