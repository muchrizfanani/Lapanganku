<?php

namespace App\Services;

use App\Models\User;
use Firebase\JWT\JWT;
use RuntimeException;

class JwtTokenIssuer
{
    /**
     * @return array{access_token: string, token_type: string, expires_in: int}
     */
    public function issue(User $user): array
    {
        $secret = config('jwt.secret');
        if (! is_string($secret) || $secret === '') {
            throw new RuntimeException('JWT_SECRET is not configured.');
        }

        $now = time();
        $ttl = max(60, (int) config('jwt.ttl', 3600));
        $token = JWT::encode([
            'iss' => config('jwt.issuer'),
            'iat' => $now,
            'exp' => $now + $ttl,
            'sub' => (string) $user->getKey(),
        ], $secret, 'HS256');

        return [
            'access_token' => $token,
            'token_type' => 'bearer',
            'expires_in' => $ttl,
        ];
    }
}
