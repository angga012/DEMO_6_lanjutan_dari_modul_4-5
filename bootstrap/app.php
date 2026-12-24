<?php

use App\Http\Middleware\EnsureCollectionOwner;
use App\Http\Middleware\RoleMiddleware;
use App\Http\Middleware\SetIndonesianApiLocale;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->api(prepend: [
            SetIndonesianApiLocale::class,
        ]);
        $middleware->alias([
            'role' => RoleMiddleware::class,
            'collection.owner' => EnsureCollectionOwner::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        //
    })->create();
