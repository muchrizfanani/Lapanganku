<?php

namespace Tests\Feature;

use App\Models\User;
use App\Models\Venue;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class VenueManagementTest extends TestCase
{
    use RefreshDatabase;

    public function test_owner_can_create_update_and_delete_a_venue(): void
    {
        Storage::fake('public');
        $owner = User::factory()->create(['role' => 'pemilik']);
        $this->actingAs($owner, 'web');

        $attributes = [
            'name' => 'Lapangan Contoh',
            'sport' => 'Futsal',
            'price' => 125000,
            'location' => 'Bandung',
            'address' => 'Jalan Olahraga 1',
            'facilities' => 'Parkir dan ruang ganti',
            'rating' => 4.5,
            'reviews' => 12,
            'status' => 'available',
        ];

        $this->post(route('venues.store'), [...$attributes, 'image' => UploadedFile::fake()->image('court.jpg')], ['Accept' => 'text/html'])
            ->assertRedirect(route('venues.index'));

        $venue = Venue::query()->where('name', 'Lapangan Contoh')->firstOrFail();
        $this->assertSame($owner->id, $venue->owner_id);
        $originalImage = $venue->image;
        Storage::disk('public')->assertExists($originalImage);

        $this->put(route('venues.update', $venue), [
            ...$attributes,
            'price' => 150000,
            'image' => UploadedFile::fake()->image('court-updated.jpg'),
        ], ['Accept' => 'text/html'])
            ->assertRedirect(route('venues.index'));
        $this->assertDatabaseHas('venues', ['id' => $venue->id, 'price' => 150000]);
        $venue->refresh();
        $this->assertNotSame($originalImage, $venue->image);
        Storage::disk('public')->assertMissing($originalImage);
        Storage::disk('public')->assertExists($venue->image);

        $this->delete(route('venues.destroy', $venue), [], ['Accept' => 'text/html'])
            ->assertRedirect(route('venues.index'));
        $this->assertDatabaseMissing('venues', ['id' => $venue->id]);
        Storage::disk('public')->assertMissing($venue->image);
    }

    public function test_venue_validation_and_owner_access_are_enforced(): void
    {
        $owner = User::factory()->create(['role' => 'pemilik']);
        $this->actingAs($owner)
            ->from(route('venues.create'))
            ->post(route('venues.store'), ['name' => '', 'sport' => 'Futsal'], ['Accept' => 'text/html'])
            ->assertRedirect(route('venues.create'))
            ->assertSessionHasErrors(['name', 'price', 'location', 'address', 'image']);

        $player = User::factory()->create(['role' => 'pemain']);
        $this->actingAs($player)->get(route('venues.index'))->assertForbidden();
    }

    public function test_venue_image_must_be_an_image_within_the_size_limit(): void
    {
        $owner = User::factory()->create(['role' => 'pemilik']);
        $this->actingAs($owner);
        $attributes = [
            'name' => 'Lapangan Validasi',
            'sport' => 'Futsal',
            'price' => 125000,
            'location' => 'Bandung',
            'address' => 'Jalan Olahraga 1',
            'status' => 'available',
        ];

        $this->from(route('venues.create'))
            ->post(route('venues.store'), [...$attributes, 'image' => UploadedFile::fake()->create('document.pdf', 12, 'application/pdf')])
            ->assertSessionHasErrors('image');

        $this->from(route('venues.create'))
            ->post(route('venues.store'), [...$attributes, 'image' => UploadedFile::fake()->image('large.jpg')->size(2049)])
            ->assertSessionHasErrors('image');
    }

    public function test_guest_is_sent_to_the_login_page(): void
    {
        $this->get(route('venues.index'), ['Accept' => 'text/html'])->assertRedirect(route('login'));
    }

    public function test_owner_can_render_venue_pages_and_sign_in(): void
    {
        $owner = User::factory()->create(['role' => 'pemilik']);
        $this->get(route('login'), ['Accept' => 'text/html'])->assertOk();

        $this->post(route('login.store'), [
            'email' => $owner->email,
            'password' => 'password',
        ], ['Accept' => 'text/html'])->assertRedirect(route('owner.dashboard'));

        $venue = Venue::create([
            'name' => 'Venue Tampilan',
            'sport' => 'Badminton',
            'price' => 80000,
            'location' => 'Jakarta',
            'address' => 'Jalan Olahraga 9',
            'status' => 'available',
            'owner_id' => $owner->id,
        ]);

        $this->get(route('venues.index'), ['Accept' => 'text/html'])->assertOk();
        $this->get(route('venues.create'), ['Accept' => 'text/html'])->assertOk();
        $this->get(route('venues.show', $venue), ['Accept' => 'text/html'])->assertOk();
        $this->get(route('venues.edit', $venue), ['Accept' => 'text/html'])->assertOk();
    }

    public function test_player_sign_in_redirects_to_player_dashboard(): void
    {
        $player = User::factory()->create(['role' => 'pemain']);
        Venue::create([
            'name' => 'Venue Untuk Pemain',
            'sport' => 'Futsal',
            'price' => 100000,
            'location' => 'Bandung',
            'address' => 'Jalan Olahraga 12',
            'status' => 'available',
        ]);

        $this->post(route('login.store'), [
            'email' => $player->email,
            'password' => 'password',
        ], ['Accept' => 'text/html'])->assertRedirect(route('player.dashboard'));

        $this->get(route('player.dashboard'), ['Accept' => 'text/html'])
            ->assertOk()
            ->assertSee('Venue Untuk Pemain');
        $this->get(route('venues.index'), ['Accept' => 'text/html'])->assertForbidden();
    }
}
