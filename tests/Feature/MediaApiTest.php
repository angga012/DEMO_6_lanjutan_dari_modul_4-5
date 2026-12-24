<?php

namespace Tests\Feature;

use App\Models\Media;
use App\Models\User;
use App\Services\JwtTokenService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class MediaApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_media_crud_endpoints_return_expected_statuses_and_data(): void
    {
        $creator = User::factory()->create(['role' => 'creator']);
        $this->withToken(app(JwtTokenService::class)->issue($creator)['token']);

        $created = $this->postJson('/api/creator/media', [
            'title' => 'First media',
            'type' => 'anime',
            'genre' => 'Adventure',
            'status' => 'upcoming',
            'rating' => 10,
        ]);

        $created->assertCreated()
            ->assertJsonPath('data.title', 'First media');

        $mediaId = $created->json('data.id');

        $this->getJson('/api/media')
            ->assertOk()
            ->assertJsonPath('data.0.id', $mediaId);

        $this->getJson("/api/media/{$mediaId}")
            ->assertOk()
            ->assertJsonPath('data.id', $mediaId);

        $this->patchJson("/api/creator/media/{$mediaId}", ['title' => 'Updated media'])
            ->assertOk()
            ->assertJsonPath('data.title', 'Updated media');

        $this->deleteJson("/api/creator/media/{$mediaId}")
            ->assertOk();

        $this->getJson("/api/media/{$mediaId}")
            ->assertNotFound();
    }

    public function test_media_validation_returns_422_for_invalid_data(): void
    {
        $creator = User::factory()->create(['role' => 'creator']);
        $this->withToken(app(JwtTokenService::class)->issue($creator)['token']);

        $this->postJson('/api/creator/media', [
            'title' => 'Invalid media',
            'type' => 'anime',
            'genre' => 'Drama',
            'status' => 'hiatus',
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['status']);

        $this->postJson('/api/creator/media', [
            'title' => 'Rating too high',
            'type' => 'anime',
            'genre' => 'Drama',
            'rating' => 11,
        ])
            ->assertUnprocessable()
            ->assertJsonPath('errors.rating.0', 'nilai rating tidak boleh lebih dari 10.');
    }

    public function test_collection_attach_update_detach_and_failure_paths(): void
    {
        $user = User::factory()->create();
        $media = $this->createMedia('Collection media');
        $collectionUrl = "/api/users/{$user->id}/collection";
        $this->withToken(app(JwtTokenService::class)->issue($user)['token']);

        $this->postJson($collectionUrl, [
            'media_id' => $media->id,
            'collection_status' => 'planned',
        ])
            ->assertCreated()
            ->assertJsonPath('data.user_collection.collection_status', 'planned');

        $this->getJson("/api/media/{$media->id}")
            ->assertOk()
            ->assertJsonPath('data.collected_by_users.0.id', $user->id);

        $this->postJson($collectionUrl, ['media_id' => $media->id])
            ->assertConflict()
            ->assertJsonValidationErrors(['media_id']);

        $this->patchJson("{$collectionUrl}/{$media->id}", [
            'collection_status' => 'completed',
            'user_rating' => 9,
        ])
            ->assertOk()
            ->assertJsonPath('data.user_collection.collection_status', 'completed')
            ->assertJsonPath('data.user_collection.user_rating', 9);

        $this->getJson($collectionUrl)
            ->assertOk()
            ->assertJsonPath('data.0.user_collection.collection_status', 'completed');

        $this->deleteJson("{$collectionUrl}/{$media->id}")
            ->assertOk();

        $this->deleteJson("{$collectionUrl}/{$media->id}")
            ->assertNotFound();
    }

    public function test_collection_validation_returns_422_for_unknown_media(): void
    {
        $user = User::factory()->create();
        $this->withToken(app(JwtTokenService::class)->issue($user)['token']);

        $this->postJson("/api/users/{$user->id}/collection", ['media_id' => 999])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['media_id']);
    }

    private function createMedia(string $title): Media
    {
        return Media::create([
            'title' => $title,
            'type' => 'anime',
            'genre' => 'Adventure',
        ]);
    }
}
