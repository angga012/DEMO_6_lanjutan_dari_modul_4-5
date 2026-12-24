<?php

namespace Tests\Feature;

use App\Models\Media;
use App\Models\User;
use App\Services\JwtTokenService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class AuthAndCreatorStudioTest extends TestCase
{
    use RefreshDatabase;

    public function test_registration_login_me_and_logout_use_revocable_jwt_tokens(): void
    {
        $this->postJson('/api/auth/register', [
            'name' => 'New User',
            'email' => 'new-user@example.com',
            'password' => 'password123',
            'password_confirmation' => 'password123',
            'role' => 'creator',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['role']);

        $registered = $this->postJson('/api/auth/register', [
            'name' => 'New User',
            'email' => 'new-user@example.com',
            'password' => 'password123',
            'password_confirmation' => 'password123',
        ])->assertCreated()
            ->assertJsonPath('user.role', 'user')
            ->assertJsonPath('token_type', 'Bearer');

        $token = $registered->json('token');

        $this->getJson('/api/auth/me')
            ->assertUnauthorized();

        $tamperedToken = substr($token, 0, -1).($token[-1] === 'a' ? 'b' : 'a');
        $this->withJwt($tamperedToken)->getJson('/api/auth/me')
            ->assertUnauthorized();

        $this->withJwt($token)->getJson('/api/auth/me')
            ->assertOk()
            ->assertJsonPath('user.email', 'new-user@example.com');

        $this->postJson('/api/auth/login', [
            'email' => 'new-user@example.com',
            'password' => 'incorrect',
        ])->assertUnprocessable();

        $this->withJwt($token)->postJson('/api/auth/logout')
            ->assertOk();

        $this->withJwt($token)->getJson('/api/auth/me')
            ->assertUnauthorized();

        $login = $this->postJson('/api/auth/login', [
            'email' => 'new-user@example.com',
            'password' => 'password123',
        ])->assertOk();

        $this->withJwt($login->json('token'))->getJson('/api/auth/me')
            ->assertOk();
    }

    public function test_only_creators_can_manage_media_and_public_catalog_remains_available(): void
    {
        $this->postJson('/api/creator/media', [])
            ->assertUnauthorized();
        $this->getJson('/api/creator/media')
            ->assertUnauthorized();

        $user = User::factory()->create();
        $userToken = app(JwtTokenService::class)->issue($user)['token'];

        $this->withJwt($userToken)->postJson('/api/creator/media', [])
            ->assertForbidden();
        $this->withJwt($userToken)->getJson('/api/creator/media')
            ->assertForbidden();

        $this->getJson('/api/media')
            ->assertOk();

        $creator = User::factory()->create(['role' => 'creator']);
        $creatorToken = app(JwtTokenService::class)->issue($creator)['token'];

        $created = $this->withJwt($creatorToken)->postJson('/api/creator/media', [
            'title' => 'Creator media',
            'type' => 'anime',
            'genre' => 'Adventure',
        ])->assertCreated();

        $mediaId = $created->json('data.id');

        $this->withJwt($creatorToken)->getJson('/api/creator/media')
            ->assertOk()
            ->assertJsonPath('data.0.id', $mediaId);

        $this->withJwt($creatorToken)->getJson("/api/creator/media/{$mediaId}")
            ->assertOk()
            ->assertJsonPath('data.id', $mediaId);

        $this->withJwt($creatorToken)->patchJson("/api/creator/media/{$mediaId}", [
            'title' => 'Updated creator media',
        ])->assertOk()
            ->assertJsonPath('data.title', 'Updated creator media');

        $this->withJwt($creatorToken)->deleteJson("/api/creator/media/{$mediaId}")
            ->assertOk();
    }

    public function test_thumbnail_upload_is_publicly_addressable_and_validated(): void
    {
        Storage::fake('public');
        $creator = User::factory()->create(['role' => 'creator']);
        $token = app(JwtTokenService::class)->issue($creator)['token'];
        $payload = [
            'title' => 'Media with thumbnail',
            'type' => 'anime',
            'genre' => 'Adventure',
        ];

        $this->withJwt($token)->post('/api/creator/media', [
            ...$payload,
            'thumbnail' => UploadedFile::fake()->create('notes.txt', 10, 'text/plain'),
        ], ['Accept' => 'application/json'])->assertUnprocessable()
            ->assertJsonValidationErrors(['thumbnail']);

        $created = $this->withJwt($token)->post('/api/creator/media', [
            ...$payload,
            'thumbnail' => UploadedFile::fake()->image('cover.png'),
        ], ['Accept' => 'application/json'])->assertCreated();

        $this->assertStringContainsString('/storage/thumbnails/', $created->json('data.thumbnail_url'));

        $media = Media::findOrFail($created->json('data.id'));
        Storage::disk('public')->assertExists($media->thumbnail_path);

        $this->withJwt($token)->post('/api/creator/media', [
            ...$payload,
            'title' => 'Oversized thumbnail media',
            'thumbnail' => UploadedFile::fake()->image('large-cover.png')->size(2049),
        ], ['Accept' => 'application/json'])->assertUnprocessable()
            ->assertJsonValidationErrors(['thumbnail']);
    }

    public function test_collection_routes_require_a_token_and_the_matching_owner(): void
    {
        $owner = User::factory()->create();
        $otherUser = User::factory()->create();
        $creator = User::factory()->create(['role' => 'creator']);

        $this->getJson("/api/users/{$owner->id}/collection")
            ->assertUnauthorized();

        $otherToken = app(JwtTokenService::class)->issue($otherUser)['token'];
        $this->withJwt($otherToken)->getJson("/api/users/{$owner->id}/collection")
            ->assertForbidden();

        $creatorToken = app(JwtTokenService::class)->issue($creator)['token'];
        $this->withJwt($creatorToken)->getJson("/api/users/{$creator->id}/collection")
            ->assertForbidden()
            ->assertJsonPath('message', 'Anda tidak memiliki izin untuk mengakses fitur ini.');
    }

    private function withJwt(string $token): static
    {
        $this->app['auth']->forgetGuards();

        return $this->withToken($token);
    }
}
