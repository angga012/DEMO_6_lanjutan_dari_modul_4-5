<?php

namespace App\Http\Middleware;

use App\Models\User;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureCollectionOwner
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->route('user');

        if (! $user instanceof User || ! $request->user()?->is($user)) {
            return response()->json([
                'message' => 'Koleksi hanya dapat diakses oleh pemilik akun.',
            ], 403);
        }

        return $next($request);
    }
}
