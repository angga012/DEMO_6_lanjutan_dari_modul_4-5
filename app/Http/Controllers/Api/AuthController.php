<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\UserResource;
use App\Models\User;
use App\Services\JwtTokenService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

class AuthController extends Controller
{
    public function __construct(private readonly JwtTokenService $tokens) {}

    /**
     * Registrasi akun baru FlipPlay dan terbitkan token API.
     */
    public function register(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'string', 'email', 'max:255', 'unique:users,email'],
            'password' => ['required', 'string', 'min:8', 'confirmed'],
            'role' => ['prohibited'],
        ]);

        $user = User::create([
            'name' => $validated['name'],
            'email' => $validated['email'],
            'password' => Hash::make($validated['password']),
        ]);

        $token = $this->tokens->issue($user);

        return response()->json([
            'message' => 'Registrasi berhasil.',
            'user' => new UserResource($user),
            ...$token,
            'token_type' => 'Bearer',
        ], 201);
    }

    /**
     * Login pengguna FlipPlay dan terbitkan token API.
     */
    public function login(Request $request): JsonResponse
    {
        $credentials = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
        ]);

        $user = User::where('email', $credentials['email'])->first();

        if (! $user || ! Hash::check($credentials['password'], $user->password)) {
            throw ValidationException::withMessages([
                'email' => ['Email atau password tidak valid.'],
            ]);
        }

        $token = $this->tokens->issue($user);

        return response()->json([
            'message' => 'Login berhasil.',
            'user' => new UserResource($user),
            ...$token,
            'token_type' => 'Bearer',
        ]);
    }

    /**
     * Ambil profil pengguna yang sedang terautentikasi.
     */
    public function me(Request $request): JsonResponse
    {
        return response()->json([
            'user' => new UserResource($request->user()),
        ]);
    }

    /**
     * Logout dan hapus token aktif pengguna.
     */
    public function logout(Request $request): JsonResponse
    {
        $this->tokens->revoke($request->bearerToken(), $request->user()->getKey());

        return response()->json([
            'message' => 'Logout berhasil.',
        ]);
    }
}
