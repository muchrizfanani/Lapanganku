<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\SaveVenueRequest;
use App\Models\Venue;
use App\Services\VenueImageStorage;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class VenueController extends Controller
{
    public function __construct(private readonly VenueImageStorage $imageStorage) {}

    public function index(): JsonResponse
    {
        return response()->json(['data' => Venue::query()->orderBy('name')->get()]);
    }

    public function store(SaveVenueRequest $request): JsonResponse
    {
        $validated = $request->validated();
        $image = $validated['image'];
        unset($validated['image']);
        $venue = new Venue($validated);
        $venue->image = $this->imageStorage->store($image);
        $venue->owner()->associate($request->user());
        $venue->save();

        return response()->json(['data' => $venue], 201);
    }

    public function show(Venue $venue): JsonResponse
    {
        return response()->json(['data' => $venue]);
    }

    public function update(SaveVenueRequest $request, Venue $venue): JsonResponse
    {
        $this->ensureManageable($venue, $request);
        $validated = $request->validated();
        $image = $validated['image'] ?? null;
        unset($validated['image']);
        $oldImage = $venue->image;
        if ($image !== null) {
            $venue->image = $this->imageStorage->store($image);
        }
        $venue->fill($validated);
        $venue->owner_id ??= $request->user()->id;
        $venue->save();
        if ($image !== null) {
            $this->imageStorage->delete($oldImage);
        }

        return response()->json(['data' => $venue]);
    }

    public function destroy(Request $request, Venue $venue): JsonResponse
    {
        $this->ensureManageable($venue, $request);
        $image = $venue->image;
        $venue->delete();
        $this->imageStorage->delete($image);

        return response()->json(['message' => 'Venue berhasil dihapus.']);
    }

    private function ensureManageable(Venue $venue, Request $request): void
    {
        abort_unless($request->user()->role === 'pemilik', 403);
        abort_if($venue->owner_id !== null && $venue->owner_id !== $request->user()->id, 403);
    }
}
