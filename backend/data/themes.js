// Word themes the host can pick when creating a lobby.
// `kind: 'holiday'` themes also change the look of the app (the front end
// styles itself from the theme id). `season` is the month range (1-12) when a
// holiday theme is "in season" and gets featured on the home page.
//
// Each entry is 'Word | hint'. The hint is shown only to the impostor (when the
// host has hints on): vague enough not to give the word away, but enough to
// help them blend in. Beta testers found the impostor had too little to go on.
//
// At the bottom, `splitEntries` turns those entries into the two shapes the
// rest of the backend uses:
//   words: ['Pizza', 'Beach', ...]           plain strings, picked from when a round starts
//   hints: { Pizza: 'Usually shared', ... }  looked up with hintFor(themeId, word)
// Keeping `words` as plain strings means the round-start code and the saved
// games (usedWords, word) don't need to change.

const themeList = [
    {
        id: 'classic',
        name: 'Classic',
        kind: 'general',
        emoji: '🎲',
        description: 'A little bit of everything',
        words: [
            'Pizza | Usually shared', 'Beach | Bring a towel', 'Guitar | Has strings', 'Airport | Long lines',
            'Library | Keep it quiet', 'Volcano | Very hot', 'Camera | Say cheese', 'Hospital | Lots of waiting',
            'Bicycle | Needs balance', 'Castle | Very old', 'Umbrella | Opens up', 'Rocket | Goes up fast',
            'Bakery | Smells good', 'Circus | A big show', 'Island | Water all around', 'Museum | Look, don’t touch',
            'Laptop | Folds shut', 'Wedding | Dress up for it', 'Subway | Underground', 'Zoo | A day trip',
            'Pyramid | Ancient', 'Submarine | Stays hidden', 'Campfire | Tell stories', 'Mirror | Reflects',
            'Treasure | Buried', 'Roller coaster | Screaming', 'Escalator | Moving', 'Fireworks | Loud and bright',
            'Piñata | Kids love it', 'Hot air balloon | Floats'
        ]
    },
    {
        id: 'animals',
        name: 'Animals',
        kind: 'general',
        emoji: '🐾',
        description: 'Creatures great and small',
        words: [
            'Penguin | Cold weather', 'Giraffe | Tall', 'Octopus | Lives in the sea', 'Kangaroo | Australia',
            'Owl | Up at night', 'Dolphin | Very smart', 'Panda | Black and white', 'Flamingo | Pink',
            'Crocodile | Big teeth', 'Hedgehog | Small and prickly', 'Elephant | Never forgets', 'Shark | Ocean',
            'Sloth | Very slow', 'Peacock | Shows off', 'Koala | Sleeps a lot', 'Zebra | Stripes',
            'Bat | Upside down', 'Camel | Desert', 'Jellyfish | Don’t touch', 'Raccoon | Goes through trash',
            'Parrot | Talks', 'Turtle | Shell', 'Wolf | Pack', 'Bee | Buzz',
            'Chameleon | Changes', 'Llama | Fluffy', 'Polar bear | Arctic', 'Squirrel | Collects things',
            'Platypus | Strange mix', 'Gorilla | Strong'
        ]
    },
    {
        id: 'food',
        name: 'Food',
        kind: 'general',
        emoji: '🍜',
        description: 'Snacks, meals and desserts',
        words: [
            'Sushi | Japan', 'Tacos | Handheld', 'Pancakes | Breakfast', 'Burrito | Wrapped up',
            'Ramen | Slurp', 'Popcorn | Movie night', 'Lasagna | Layers', 'Croissant | France',
            'Cheesecake | Dessert', 'Dumplings | Steamed', 'Nachos | Share the plate', 'Waffles | Grid pattern',
            'Curry | Spicy', 'Hot dog | Ballpark', 'Donut | Has a hole', 'Salad | Healthy',
            'Empanada | Folded', 'Pretzel | Twisted', 'Smoothie | Use a straw', 'Paella | Big pan',
            'Brownie | Chocolate', 'Omelette | Eggs', 'Churros | Sugary', 'Pho | Vietnam',
            'Mac and cheese | Comfort food', 'Cuban sandwich | Pressed', 'Guacamole | Green',
            'Fried chicken | Crispy', 'Ice cream | Melts', 'Bubble tea | Chewy'
        ]
    },
    {
        id: 'places',
        name: 'Places',
        kind: 'general',
        emoji: '🗺️',
        description: 'Spots around town and the world',
        words: [
            'Gym | Sweat', 'Movie theater | Dark room', 'Grocery store | Carts', 'Theme park | Tickets',
            'Bowling alley | Rental shoes', 'Farm | Early mornings', 'Space station | Floating',
            'Dentist | Open wide', 'Train station | Schedules', 'Stadium | Crowds', 'Aquarium | Glass walls',
            'Casino | Lucky', 'Ski resort | Cold', 'Laundromat | Spinning', 'Jungle | Humid',
            'Desert | Dry', 'Lighthouse | Coast', 'Cruise ship | Vacation', 'Prison | Locked',
            'Classroom | Desks', 'Car wash | Wet', 'Hotel | Check in', 'Haunted house | Scary', 'Bank | Money',
            'Hair salon | Mirrors', 'Gas station | Quick stop', 'Water park | Swimsuits',
            'Arcade | Tokens', 'Fire station | Ready to go', 'Parking garage | Levels'
        ]
    },
    {
        id: 'sports',
        name: 'Sports',
        kind: 'general',
        emoji: '🏀',
        description: 'Games, gear and the big leagues',
        words: [
            'Basketball | Hoops', 'Soccer | Worldwide', 'Tennis | Racket', 'Golf | Quiet crowd',
            'Surfing | Waves', 'Boxing | Gloves', 'Bowling | Lanes', 'Skiing | Mountains',
            'Baseball | Innings', 'Volleyball | Net', 'Hockey | Ice', 'Swimming | Pool',
            'Gymnastics | Flexible', 'Karate | Belts', 'Archery | Aim', 'Skateboarding | Tricks',
            'Wrestling | Mat', 'Fencing | Masks', 'Rowing | Team boat', 'Cycling | Long rides',
            'Badminton | Light and fast', 'Rugby | Rough', 'Marathon | Long distance', 'Ping pong | Small table',
            'Pickleball | Trendy', 'Football | Helmets', 'Figure skating | Spins', 'Rock climbing | Grip',
            'Lacrosse | Sticks', 'Horse racing | Bets'
        ]
    },
    {
        id: 'jobs',
        name: 'Jobs',
        kind: 'general',
        emoji: '💼',
        description: 'Who does what for a living',
        words: [
            'Firefighter | Brave', 'Chef | Kitchen', 'Astronaut | Training', 'Dentist | Appointments',
            'Pilot | Uniform', 'Teacher | Grading', 'Plumber | Tools', 'Lifeguard | Whistle',
            'Detective | Clues', 'Barber | Scissors', 'Farmer | Outdoors', 'Magician | Tricks',
            'Nurse | Scrubs', 'Librarian | Organized', 'Mechanic | Grease', 'Photographer | Angles',
            'Lawyer | Arguments', 'Waiter | Tips', 'Architect | Plans', 'Mail carrier | Routes',
            'Zookeeper | Feeding time', 'DJ | Loud', 'Scientist | Experiments', 'Clown | Makeup',
            'Veterinarian | Patients can’t talk', 'Software engineer | Screens', 'Tattoo artist | Needles',
            'Dog walker | Leashes', 'News anchor | Camera', 'Personal trainer | Reps'
        ]
    },
    {
        id: 'at-home',
        name: 'Around the House',
        kind: 'general',
        emoji: '🏠',
        description: 'Stuff you have at home',
        words: [
            'Toaster | Kitchen counter', 'Couch | Sit down', 'Microwave | Beeps', 'Pillow | Soft',
            'Toothbrush | Twice a day', 'Fridge | Cold inside', 'Vacuum | Noisy', 'Lamp | Switch',
            'Bathtub | Relax', 'Alarm clock | Mornings', 'Remote control | Lost often', 'Blender | Spins fast',
            'Ceiling fan | Above you', 'Washing machine | Laundry day', 'Doorbell | Visitors',
            'Shower curtain | Bathroom', 'Coffee maker | Wake up', 'Bookshelf | Rows', 'Rug | Floor',
            'Trash can | Take it out', 'Candle | Flame', 'Smoke detector | Beeping', 'Mailbox | Outside',
            'Closet | Hidden away', 'Dishwasher | After dinner', 'Air conditioner | Florida summers',
            'Houseplant | Water it', 'Junk drawer | Messy', 'Garage | Cars', 'Welcome mat | Front door'
        ]
    },
    {
        id: 'tech',
        name: 'Tech',
        kind: 'general',
        emoji: '💻',
        description: 'Gadgets, apps and the internet',
        words: [
            'Wi-Fi | Password', 'Selfie | Phone', 'Headphones | Ears', 'Password | Secret',
            'Charger | Low battery', 'Emoji | Expressive', 'Keyboard | Typing', 'Video game | Controller',
            'Podcast | Listen', 'Robot | Metal', 'Hashtag | Social media', 'Group chat | Notifications',
            'Smartwatch | Wrist', 'Printer | Paper jam', 'Drone | Flies', 'Virtual reality | Headset',
            'Spam | Unwanted', 'Livestream | Real time', 'Bluetooth | Pairing', 'Meme | Funny',
            'Screenshot | Capture', 'Streaming service | Subscription', 'Online shopping | Delivery',
            'GPS | Directions', 'Cloud storage | Backup', 'Touchscreen | Tap', 'QR code | Scan',
            'Self-driving car | Future', 'Voice assistant | Listening', 'Computer virus | Bad news'
        ]
    },
    {
        id: 'music',
        name: 'Music',
        kind: 'general',
        emoji: '🎵',
        description: 'Instruments, genres and concerts',
        words: [
            'Piano | Keys', 'Drums | Loud', 'Violin | Elegant', 'Karaoke | Sing along', 'Concert | Crowds',
            'Microphone | Stage', 'Saxophone | Smooth', 'Trumpet | Brass', 'Choir | Groups', 'Reggaeton | Dance',
            'Rap | Rhymes', 'Opera | Dramatic', 'Lullaby | Sleepy', 'Jazz | Improvised', 'Country | Boots',
            'Music festival | Weekend', 'Vinyl record | Spins', 'Harmonica | Pocket-sized', 'Ukulele | Small',
            'Marching band | Uniforms', 'Playlist | Shuffle', 'Encore | One more', 'Headliner | Main event',
            'Salsa | Partner', 'Rock | Electric', 'Flute | Wind', 'Conductor | Leads', 'Tambourine | Shake',
            'Music video | Watch it', 'Album cover | Artwork'
        ]
    },
    {
        id: 'college',
        name: 'Campus Life',
        kind: 'general',
        emoji: '🎓',
        description: 'Classes, dorms and finals week',
        words: [
            'Finals week | Stressful', 'Dorm room | Small', 'Dining hall | Swipes', 'Group project | Teamwork',
            'Office hours | Questions', 'Textbook | Expensive', 'All-nighter | Tired', 'Graduation | Caps',
            'Roommate | Sharing', 'Parking pass | Never enough', 'Syllabus | First day', 'Lecture hall | Rows',
            'Study group | Together', 'Career fair | Resumes', 'Spring break | Freedom', 'Frat party | Loud',
            'Student ID | Lanyard', 'Pop quiz | Surprise', 'Tailgate | Before the game', 'Internship | Experience',
            'Coffee shop | Laptops', 'Club meeting | Pizza', 'Campus tour | Walking', 'Scholarship | Free money',
            'Library cubicle | Quiet', 'Professor | Lectures', 'Homework | Due tonight', 'Shuttle bus | Waiting',
            'Commencement | Ceremony', 'Lab report | Data'
        ]
    },
    {
        id: 'halloween',
        name: 'Halloween',
        kind: 'holiday',
        emoji: '🎃',
        season: [10, 10],
        description: 'Spooky season',
        words: [
            'Pumpkin | Orange', 'Ghost | Boo', 'Witch | Hat', 'Vampire | Night', 'Zombie | Slow',
            'Mummy | Wrapped', 'Skeleton | Bones', 'Werewolf | Moon', 'Candy corn | Love it or hate it',
            'Black cat | Bad luck', 'Spider web | Corners', 'Haunted house | Screams', 'Cauldron | Bubbling',
            'Broomstick | Flying', 'Costume | Dress up', 'Trick or treat | Doorbells', 'Graveyard | Quiet',
            'Bat | Wings', 'Jack-o-lantern | Glowing', 'Frankenstein | Monster', 'Potion | Mix',
            'Scarecrow | Fields', 'Coffin | Box', 'Full moon | Night sky', 'Candy bag | Full',
            'Haunted hayride | Bumpy', 'Fog machine | Spooky', 'Spell book | Magic',
            'Tombstone | Engraved', 'Crystal ball | Future'
        ]
    },
    {
        id: 'thanksgiving',
        name: 'Thanksgiving',
        kind: 'holiday',
        emoji: '🦃',
        season: [11, 11],
        description: 'Feasts, family and football',
        words: [
            'Turkey | Main dish', 'Stuffing | Side', 'Cranberry sauce | Can shape', 'Pumpkin pie | Whipped cream',
            'Mashed potatoes | Creamy', 'Gravy | Pour it', 'Parade | Floats', 'Pilgrim | History',
            'Cornucopia | Overflowing', 'Wishbone | Pull', 'Football | TV', 'Leftovers | Next day',
            'Sweet potato | Orange', 'Apple cider | Warm drink', 'Corn | Yellow', 'Harvest | Fall',
            'Acorn | Small', 'Scarecrow | Fields', 'Hayride | Bumpy', 'Maple leaf | Falling',
            'Black Friday | Deals', 'Pecan pie | Nutty', 'Dinner table | Everyone', 'Nap | After eating',
            'Grandma | Hugs', 'Kids table | Too small', 'Friendsgiving | Potluck', 'Stretchy pants | Comfortable',
            'Dinner rolls | Bread basket', 'Turkey trot | Morning race'
        ]
    },
    {
        id: 'winter-holidays',
        name: 'Winter Holidays',
        kind: 'holiday',
        emoji: '🎄',
        season: [12, 12],
        description: 'Snow, lights and presents',
        words: [
            'Christmas tree | Decorated', 'Snowman | Melts', 'Reindeer | Antlers', 'Menorah | Eight',
            'Stocking | Hung up', 'Gingerbread | Spiced', 'Elf | Helper', 'Sleigh | Ride',
            'Candy cane | Striped', 'Mistletoe | Look up', 'Ornament | Fragile', 'Hot cocoa | Marshmallows',
            'Snowflake | Unique', 'Present | Wrapped', 'Fireplace | Cozy', 'Wreath | Door',
            'Dreidel | Spin', 'Ice skating | Rink', 'Eggnog | Creamy', 'Santa | Beard',
            'Carolers | Doorstep', 'Ugly sweater | Party', 'North Pole | Far away', 'New Year countdown | Midnight',
            'Nochebuena | Late dinner', 'Holiday lights | Twinkling', 'Gift exchange | Secret', 'Kwanzaa | Candles',
            'Snow globe | Shake it', 'Sledding | Hill'
        ]
    },
    {
        id: 'valentines',
        name: "Valentine's Day",
        kind: 'holiday',
        emoji: '💘',
        season: [2, 2],
        description: 'Hearts and chocolates',
        words: [
            'Roses | Red', 'Chocolate | Box', 'Cupid | Aim', 'Love letter | Paper', 'Teddy bear | Cuddly',
            'Candlelit dinner | Fancy', 'Heart | Shape', 'Kiss | Close', 'Bouquet | Flowers', 'Ring | Shiny',
            'Date night | Plans', 'Card | Message', 'Perfume | Scent', 'Candy hearts | Sayings',
            'Picnic | Blanket', 'Serenade | Song', 'Arrow | Pointed', 'Champagne | Bubbly', 'Dance | Music',
            'Poem | Words', 'Locket | Necklace', 'Balloon | Floats', 'Strawberries | Dipped', 'Movie night | Couch',
            'Galentine’s | Friends', 'Secret admirer | Mystery', 'Reservation | Restaurant', 'Single | Alone',
            'Proposal | One knee', 'Love song | Radio'
        ]
    },
    {
        id: 'fourth-of-july',
        name: 'Fourth of July',
        kind: 'holiday',
        emoji: '🎆',
        season: [7, 7],
        description: 'Fireworks and cookouts',
        words: [
            'Fireworks | Night sky', 'Barbecue | Smoke', 'Flag | Waving', 'Parade | Street', 'Hot dog | Bun',
            'Watermelon | Seeds', 'Sparkler | Handheld', 'Picnic | Outdoors', 'Bald eagle | Symbol',
            'Lemonade | Sour', 'Beach | Sand', 'Statue of Liberty | Torch', 'Cornhole | Bags',
            'Hamburger | Grill', 'Pool party | Splash', 'Marching band | Drums', 'Apple pie | Classic',
            'Corn on the cob | Butter', 'Uncle Sam | Hat', 'Cooler | Ice', 'Sunscreen | Burn',
            'Lawn chair | Folding', 'Ice cream | Cone', 'Grill | Flames', 'Red, white and blue | Colors',
            'Road trip | Car', 'Block party | Neighbors', 'Glow sticks | Night',
            'Popsicle | Drips', 'Water balloon | Toss'
        ]
    }
];

// 'Word | hint' -> words: ['Word'], hints: { Word: 'hint' }
const splitEntries = (t) => {
    const pairs = t.words.map((entry) => entry.split('|').map((s) => s.trim()));
    return { ...t, words: pairs.map(([word]) => word), hints: Object.fromEntries(pairs) };
};

const themes = themeList.map(splitEntries);

const findTheme = (id) => themes.find((t) => t.id === id);

// Holiday themes whose season includes the given date (used to feature one).
const inSeason = (date = new Date()) => {
    const month = date.getMonth() + 1;
    return themes.filter((t) => t.season && month >= t.season[0] && month <= t.season[1]);
};

// The impostor's hint for a word in a theme, or null if there isn't one.
const hintFor = (themeId, word) => findTheme(themeId)?.hints[word] ?? null;

// Public view of a theme: everything except the word list and the hints.
const publicTheme = (t, date = new Date()) => ({
    id: t.id,
    name: t.name,
    kind: t.kind,
    emoji: t.emoji,
    description: t.description,
    wordCount: t.words.length,
    inSeason: inSeason(date).some((s) => s.id === t.id)
});

module.exports = { themes, findTheme, inSeason, publicTheme, hintFor };
