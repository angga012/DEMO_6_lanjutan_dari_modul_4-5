<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\CollectionController;
use App\Http\Controllers\Api\MediaController;
use Illuminate\Support\Facades\Route;

Route::prefix('auth')->group(function () {
    Route::post('/register', [AuthController::class, 'register']);
    Route::post('/login', [AuthController::class, 'login']);
});

Route::middleware('auth:api')->prefix('auth')->group(function () {
    Route::get('/me', [AuthController::class, 'me']);
    Route::post('/logout', [AuthController::class, 'logout']);
});

Route::get('/media', [MediaController::class, 'index']);
Route::get('/media/{medium}', [MediaController::class, 'show']);

Route::middleware(['auth:api', 'role:creator'])
    ->prefix('creator')
    ->name('creator.')
    ->group(function () {
        Route::apiResource('media', MediaController::class);
    });

Route::middleware(['auth:api', 'role:user', 'collection.owner'])
    ->prefix('users/{user}/collection')
    ->group(function () {
        Route::get('/', [CollectionController::class, 'index']);
        Route::post('/', [CollectionController::class, 'store']);
        Route::patch('/{media}', [CollectionController::class, 'update']);
        Route::delete('/{media}', [CollectionController::class, 'destroy']);
    });
