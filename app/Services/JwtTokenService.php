<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use JsonException;

class JwtTokenService
{
    /**
     * @return array{token: string, expires_at: string}
     */
    public function issue(User $user): array
    {
        $issuedAt = now();
        $expiresAt = $issuedAt->copy()->addMinutes((int) config('jwt.ttl', 60));
        $tokenId = (string) Str::uuid();
        $claims = [
            'sub' => (string) $user->getKey(),
            'jti' => $tokenId,
            'iat' => $issuedAt->getTimestamp(),
            'exp' => $expiresAt->getTimestamp(),
        ];
        $header = $this->encode(['typ' => 'JWT', 'alg' => 'HS256']);
        $payload = $this->encode($claims);
        $unsignedToken = $header.'.'.$payload;
        $token = $unsignedToken.'.'.$this->base64UrlEncode(
            hash_hmac('sha256', $unsignedToken, $this->secret(), true)
        );

        DB::table('jwt_tokens')->insert([
            'jti' => $tokenId,
            'user_id' => $user->getKey(),
            'expires_at' => $expiresAt,
            'revoked_at' => null,
            'created_at' => $issuedAt,
            'updated_at' => $issuedAt,
        ]);

        return [
            'token' => $token,
            'expires_at' => $expiresAt->toISOString(),
        ];
    }

    public function authenticate(?string $token): ?User
    {
        $claims = $this->decode($token);

        if ($claims === null) {
            return null;
        }

        $activeToken = DB::table('jwt_tokens')
            ->where('jti', $claims['jti'])
            ->where('user_id', $claims['sub'])
            ->whereNull('revoked_at')
            ->where('expires_at', '>', now())
            ->exists();

        return $activeToken ? User::find($claims['sub']) : null;
    }

    public function revoke(?string $token, int|string $userId): void
    {
        $claims = $this->decode($token);

        if ($claims === null || (string) $claims['sub'] !== (string) $userId) {
            return;
        }

        DB::table('jwt_tokens')
            ->where('jti', $claims['jti'])
            ->where('user_id', $userId)
            ->whereNull('revoked_at')
            ->update([
                'revoked_at' => now(),
                'updated_at' => now(),
            ]);
    }

    /**
     * @return array{sub: string, jti: string, iat: int, exp: int}|null
     */
    private function decode(?string $token): ?array
    {
        if ($token === null || strlen($token) > 8192) {
            return null;
        }

        $parts = explode('.', $token);
        if (count($parts) !== 3) {
            return null;
        }

        [$encodedHeader, $encodedPayload, $encodedSignature] = $parts;
        $header = $this->base64UrlDecode($encodedHeader);
        $payload = $this->base64UrlDecode($encodedPayload);
        $signature = $this->base64UrlDecode($encodedSignature);

        if ($header === null || $payload === null || $signature === null) {
            return null;
        }

        try {
            $headerData = json_decode($header, true, 512, JSON_THROW_ON_ERROR);
            $claims = json_decode($payload, true, 512, JSON_THROW_ON_ERROR);
        } catch (JsonException) {
            return null;
        }

        if (! is_array($headerData) || ($headerData['alg'] ?? null) !== 'HS256'
            || ! is_array($claims)
            || ! isset($claims['sub'], $claims['jti'], $claims['iat'], $claims['exp'])
            || ! is_string($claims['sub']) || ! ctype_digit($claims['sub'])
            || ! is_string($claims['jti'])
            || ! is_int($claims['iat']) || ! is_int($claims['exp'])
            || $claims['exp'] <= now()->getTimestamp()
            || $claims['iat'] > now()->addMinute()->getTimestamp()) {
            return null;
        }

        $unsignedToken = $encodedHeader.'.'.$encodedPayload;
        $expectedSignature = hash_hmac('sha256', $unsignedToken, $this->secret(), true);

        if (! hash_equals($expectedSignature, $signature)) {
            return null;
        }

        return [
            'sub' => $claims['sub'],
            'jti' => $claims['jti'],
            'iat' => $claims['iat'],
            'exp' => $claims['exp'],
        ];
    }

    private function encode(array $value): string
    {
        return $this->base64UrlEncode(json_encode($value, JSON_THROW_ON_ERROR));
    }

    private function base64UrlEncode(string $value): string
    {
        return rtrim(strtr(base64_encode($value), '+/', '-_'), '=');
    }

    private function base64UrlDecode(string $value): ?string
    {
        $decoded = base64_decode(strtr($value, '-_', '+/').str_repeat('=', (4 - strlen($value) % 4) % 4), true);

        return $decoded === false ? null : $decoded;
    }

    private function secret(): string
    {
        $key = config('jwt.secret') ?: config('app.key');

        if (! is_string($key) || $key === '') {
            throw new \RuntimeException('JWT_SECRET atau APP_KEY harus dikonfigurasi.');
        }

        if (str_starts_with($key, 'base64:')) {
            $decoded = base64_decode(substr($key, 7), true);
            if ($decoded === false) {
                throw new \RuntimeException('Konfigurasi kunci JWT base64 tidak valid.');
            }

            return $decoded;
        }

        return $key;
    }
}
