/* ============ dialogue-config.js — Pokemon Park: the words of the residents (design doc 6.2, "Dialogue moments") ============
 * DATA ONLY. The selection is in dialogue.js; the validation (dialogue.js check, run by a test and by the Bond lab of the dev mode) holds the
 * rules of this table:
 *
 *   - every line is at most 90 characters, original, warm and short; a sanctuary voice: never harsh, never guilt-tripping, never about
 *     another game, a brand or a real person (BondConfig.FORBIDDEN); a line never starts with a placeholder
 *   - placeholders: {name} the resident's nickname or species, {park} the park it lives in, {weather} the weather in words, {item} what it was
 *     given, {n} a count, {partner} the favourite partner (only in ABOUT_PARTNER); every event lists the ones it may use (EVENTS[..].ph)
 *   - VOICES[personality][event][group]: the five personalities (Curious, Calm, Energetic, Shy, Protective) in the TONE of the bond tier.
 *     The common events (tap, greet, work, rest, weather, return) have THREE tone groups with at least three lines each:
 *         a = tier 0 (polite, a little unsure) · b = tiers 1-2 (warm) · c = tier 3 (playful and trusting)
 *     The rare events have TWO groups with at least two lines each:  lo = tiers 0-1 · hi = tiers 2-3
 *   - WEATHER lines (any voice), TYPES flavour (18 types, two lines each, used one time in four), SPECIES lines (a few starters), ABOUT_PARTNER
 *   - MOMENTS[personality][tier 1..3]: the bond moment scripts (3 or 4 lines, about 40 words). A line that starts with "~" is narration.
 * To add lines: append strings to the right array; no id to invent (an id is a short hash of the text); then run `node --test tests/park-bond-dialogue.test.cjs`.
 */
G.Park = G.Park || {};
G.Park.DialogueConfig = (() => {
  const PERSONALITIES = ["Curious", "Calm", "Energetic", "Shy", "Protective"];

  /**
   * The events. `common` = three tone groups of at least three lines, else two groups of at least two. `ph` = the placeholders a line of the event may
   * use ({name} and {park} are always supplied). `who` = who speaks (for the docs and the dev lab).
   */
  const EVENTS = {
    tap: { common: true, ph: ["name", "park"], who: "the resident the player clicked, or the one the Talk button is for" },
    greet: { common: true, ph: ["name", "park"], who: "the partner (or the closest friend of the park) when the park opens and on a welcome back" },
    work: { common: true, ph: ["name", "park"], who: "a resident that was given a job" },
    rest: { common: true, ph: ["name", "park"], who: "a resident that was stood down from its job, or one resting in the scene" },
    weather: { common: true, ph: ["name", "park", "weather"], who: "a resident of the park, when the weather changes" },
    return: { common: true, ph: ["name", "park"], who: "the partner (or the leader) when an expedition ended: complete" },
    return_retreat: { ph: ["name", "park"], who: "the partner (or the leader) when the team retreated" },
    return_tired: { ph: ["name", "park"], who: "the partner (or the leader) when the team ran out of energy" },
    rescue: { ph: ["name", "park"], who: "the partner (or the leader) when the trip rescued someone" },
    catch: { ph: ["name", "park", "n"], who: "a newcomer that joined a park" },
    hatch: { ph: ["name", "park"], who: "a newborn that hatched" },
    evolve_pre: { ph: ["name", "park"], who: "the resident whose evolution scene begins" },
    evolve: { ph: ["name", "park"], who: "the resident that evolved" },
    request: { ph: ["name", "park", "n"], who: "the partner (or the closest friend of the park) when a visitor request was claimed" },
    gift: { ph: ["name", "park", "item"], who: "the resident that was given a berry" },
    upkeep: { ph: ["name", "park"], who: "the partner (or the closest friend of the park) when its upkeep runs short: gentle" },
    store: { ph: ["name", "park"], who: "the resident sent to Storage" },
    withdraw: { ph: ["name", "park"], who: "the resident that came out of Storage" },
    release: { ph: ["name", "park"], who: "the resident that is released into the wild: a farewell" },
    shiny: { ph: ["name", "park"], who: "a shiny newcomer that joined" },
    legend: { ph: ["name", "park"], who: "the partner (or the closest friend of the park) when a legend answers or a guardian stays" },
  };
  const GROUPS = { common: ["a", "b", "c"], rare: ["lo", "hi"] };
  /** The tone group of a bond tier (0..3) for a common event (a, b, c) or a rare one (lo, hi). */
  const groupOf = (tier, common) => (common ? (tier >= 3 ? "c" : tier >= 1 ? "b" : "a") : tier >= 2 ? "hi" : "lo");

  const VOICES = {
    // ---------------------------------------------------------------- Curious: asks, notices, collects small discoveries
    Curious: {
      tap: {
        a: ["Oh! Hello. Was there something you wanted to show me?", "Hello. I was just wondering what that sound was.", "Yes? I'm listening, if you'd like to talk."],
        b: ["Hi! I found something interesting by the path. Want to see?", "You came to say hello? I was hoping you would.", "Ooh, a visit! Tell me everything about your day."],
        c: ["There you are! I saved you the best discoveries.", "Quick, guess what I found! Oh, I'll just tell you.", "Everything is more interesting when you are around."],
      },
      greet: {
        a: ["Good to see the park again. I'm still learning my way around.", "Hello. I hope it's all right if I look around a little.", "Welcome. I noticed some new smells today."],
        b: ["You're back! I kept a list of things to tell you.", "Welcome back! The garden had a surprise this morning.", "Hello again! I explored a new corner while you were gone."],
        c: ["You're here! I knew it was you before I even looked.", "Finally! I have so many stories saved up for you.", "Welcome home! Let's go and find something new together."],
      },
      work: {
        a: ["I'll try my best at this. Please tell me if I'm doing it wrong.", "A job! I'd like to understand how this works first.", "I'll start now. It looks interesting."],
        b: ["I like this job. There's always something new to notice.", "Leave it to me! I might even find a better way to do it.", "Working here is full of little discoveries."],
        c: ["Watch this! I figured out a trick for the job.", "Best job ever, because you trust me with it.", "I'll do it twice as curious and twice as well!"],
      },
      rest: {
        a: ["I'll rest a little. I'm still thinking about everything here.", "Just a short break. I'm watching the clouds.", "Resting now, if that's all right."],
        b: ["A nap sounds nice. I'll dream about new places.", "Resting and wondering what's over the hill.", "I'll watch the clouds for a bit. They keep changing."],
        c: ["Wake me if anything interesting happens. Anything!", "Napping, but one ear is open for you.", "I'm resting. Don't worry, I'm still plotting adventures."],
      },
      weather: {
        a: ["The {weather} is new to me here. It's rather interesting.", "I'm noticing how the {weather} changes the park.", "Hello, {weather}. I'm still learning what you do."],
        b: ["Have you noticed the {weather} today? Everything looks different.", "I love how the {weather} changes the smells.", "The {weather} makes every corner of {park} feel new."],
        c: ["Look, {weather}! Come on, adventure time.", "Even the {weather} is better with you around.", "A {weather} day! Let's go and see what changed outside."],
      },
      return: {
        a: ["We're back. I saw many new things out there.", "That was quite a trip. Thank you for including me.", "Home again. I have a lot to think about."],
        b: ["What a trip! I have so much to tell you.", "Out there was wonderful. Thanks for bringing me along.", "Home again, and my head is full of new ideas."],
        c: ["We did it! Let's do the next one tomorrow.", "Best trip yet, because we went together.", "I saw so much! Now let me tell you everything, twice."],
      },
      return_retreat: {
        lo: ["We came home early. That was a sensible choice.", "A short trip, but I learned something anyway."],
        hi: ["We turned back in time. That was smart of you.", "No worries. We'll explore farther next time."],
      },
      return_tired: {
        lo: ["I'm very tired. A rest will fix everything.", "That was long. I need a quiet corner."],
        hi: ["Phew, that was a long one! Rest first, adventures later.", "I ran out of steam, but I had fun. Let's rest."],
      },
      rescue: {
        lo: ["Someone needed help. I'm glad we noticed.", "They were hidden away. I'm glad we found them."],
        hi: ["We found them together! I knew we would.", "You noticed them first. That was clever of you."],
      },
      catch: {
        lo: ["A new face! May I ask where you come from?", "Welcome. I have a hundred questions, but they can wait."],
        hi: ["Another friend! Let's show them everything.", "A newcomer! I'll give them the tour.", "That makes {n} of us in {park}. It feels so cosy!"],
      },
      hatch: {
        lo: ["A new little one. Hello! Look at those curious eyes.", "Something new in the world. Hello, small one."],
        hi: ["They hatched! Can I be the first to show them around?", "Look at that tiny face! They'll ask so many questions."],
      },
      evolve_pre: {
        lo: ["Something is changing. It's strange and interesting.", "I feel very odd. Let's see what happens."],
        hi: ["Here it comes! Stay close, I want you to see.", "I'm changing! Isn't that exciting?"],
      },
      evolve: {
        lo: ["I look different, but I'm still me. How curious.", "A new shape! I'll need a while to explore it."],
        hi: ["Do you like it? I'm still me, just new!", "New me! Come on, let's find out what I can do."],
      },
      request: {
        lo: ["A visitor left happy. That's a nice thing to notice.", "Someone was pleased with the park. Good."],
        hi: ["The visitors are happy, and that's because of you!", "Another happy visitor! Our park is getting well known."],
      },
      gift: {
        lo: ["A {item}? Thank you. I'd like to try it.", "Oh, a {item}. That's thoughtful of you."],
        hi: ["A {item}! You know exactly what I like.", "Yum, a {item}! I'll save the best bite for you."],
      },
      upkeep: {
        lo: ["The park seems a little short on coins. Just something I noticed.", "I heard the upkeep is late. It will sort itself out."],
        hi: ["The coins are short, but we'll sort it out together.", "Running low on coins? Let's puzzle it out."],
      },
      store: {
        lo: ["I'll rest in Storage. I'm curious what it's like.", "Storage, then. See you soon."],
        hi: ["I'll be in Storage. Come and visit me soon!", "Rest time! Promise you'll fetch me for the next adventure."],
      },
      withdraw: {
        lo: ["Hello again. It's good to see the park.", "I'm out. Thank you for coming for me."],
        hi: ["I'm back! Did I miss anything good?", "Out of Storage and ready for anything!"],
      },
      release: {
        lo: ["Thank you for everything. I'll remember the park.", "I'm off to see the wide world. Thank you."],
        hi: ["I'll never forget you. Maybe our paths cross again.", "The wide world awaits. Thank you for every day here."],
      },
      shiny: {
        lo: ["Look at that sparkle! How rare and curious.", "Oh! Something shining just arrived."],
        hi: ["Did you see that shine? Come on, let's say hello!", "Sparkles! I have to get a closer look."],
      },
      legend: {
        lo: ["A very old presence is here. It's quiet and kind.", "Something ancient is nearby. I feel humble."],
        hi: ["Something ancient is near. Stay beside me, I'll help you listen.", "A legend, right here! You make big moments feel safe."],
      },
    },

    // ---------------------------------------------------------------- Calm: slow, quiet, content
    Calm: {
      tap: {
        a: ["Hello. I was just listening to the grass.", "Oh, hello. Take your time, I'm in no hurry.", "Yes? I'm here, if you'd like some company."],
        b: ["Hello, friend. Sit with me a moment, if you like.", "I'm glad you stopped by. The air is nice today.", "You can lean on this tree with me. It's good for thinking."],
        c: ["There you are. Everything is calmer when you're close.", "Come, sit. I saved the best spot in the sun for you.", "Just being near you is my favourite part of the day."],
      },
      greet: {
        a: ["Good day. The park looks peaceful.", "Hello. I hope your day has been gentle.", "Welcome back. Everything is quiet here."],
        b: ["Welcome back. I felt you coming, somehow.", "Good to see you. The park was quiet without you.", "You're here. Let's take a slow walk."],
        c: ["You're home. Now the day can truly begin.", "Ah, there you are. I already saved you a warm spot.", "My favourite person has arrived. Let's go slowly."],
      },
      work: {
        a: ["I'll do this carefully, one step at a time.", "A task. All right, I'll go at a steady pace.", "I'll begin. Please tell me if it needs changing."],
        b: ["A steady job suits me. I'll do it well.", "Work goes easier when it's quiet. Thank you for this.", "One careful step at a time. It will be fine."],
        c: ["Working beside you is peaceful, even when it's hard.", "I'll take care of it. You can relax, friend.", "This job feels like a long, easy breath."],
      },
      rest: {
        a: ["I'll rest a moment. Thank you for the quiet.", "Resting. The breeze is lovely here.", "A short pause, if that's all right."],
        b: ["Resting is the best part of a good day.", "I'll close my eyes for a moment. Wake me gently.", "A nap in the sun. Wonderful."],
        c: ["I can sleep easy now. I know you're nearby.", "Rest well, together. That's all I ask of a day.", "Quiet and warm, with you here. What more is there?"],
      },
      weather: {
        a: ["The {weather} is gentle today. I don't mind it.", "I'm watching the {weather}. It's soothing.", "The {weather} makes {park} feel different. I like it."],
        b: ["I enjoy the {weather}. It slows the day down.", "Listen to the {weather}. It sounds like the park breathing.", "The {weather} suits {park}, don't you think?"],
        c: ["Any {weather} is a good day, if you're here.", "Let's sit and watch the {weather} together.", "Even the {weather} feels friendly with you nearby."],
      },
      return: {
        a: ["We're home safely. That is enough.", "A long walk. Thank you for taking care of us.", "I'm glad to be back in {park}."],
        b: ["We're back. It was a good walk, and a gentle one.", "I'm glad we went together. Now, some rest.", "Home again. {park} smells wonderful."],
        c: ["Every road is easier with you. Welcome home, both of us.", "We made it back, and I'm happy to be next to you.", "A fine trip. Let's rest and tell the grass about it."],
      },
      return_retreat: {
        lo: ["We turned back. That was wise.", "Coming home early is no failure."],
        hi: ["We chose the safe path. I'm proud of us.", "A short walk, but a good decision. Rest now."],
      },
      return_tired: {
        lo: ["I'm tired. A quiet rest will fix it.", "That was long. I need a gentle sleep."],
        hi: ["Rest first, stories later. I'm very glad we're home.", "I'm worn out, but happy. Let's nap together."],
      },
      rescue: {
        lo: ["I'm glad they're safe now.", "They'll be all right. We helped in time."],
        hi: ["You noticed them when no one else would. That was kind.", "Together, we made it gentle for them."],
      },
      catch: {
        lo: ["Welcome. There is no rush to settle in.", "Hello, newcomer. Take all the time you need."],
        hi: ["Another friend. The park grows warmer.", "A new face. I'll make them feel at home."],
      },
      hatch: {
        lo: ["A new life. Quietly wonderful.", "Hello, little one. The world is gentle here."],
        hi: ["A tiny new friend. I'll watch over them with you.", "They are so small. Let's keep the park calm for them."],
      },
      evolve_pre: {
        lo: ["Something is changing inside me. I'll stay calm.", "A warm feeling. Let's see where it goes."],
        hi: ["I'm changing, but with you here, I'm not afraid.", "Stay with me while it happens. Thank you."],
      },
      evolve: {
        lo: ["A new form. I'll get used to it, slowly.", "I'm still myself. It's just a new shape."],
        hi: ["Same heart, new shape. I hope you like it.", "Thank you for being here for this change."],
      },
      request: {
        lo: ["A visitor left happy. Good.", "Someone found what they needed here. That's nice."],
        hi: ["Another visitor smiling. This is what the park is for.", "You made someone's day. I'm proud to be beside you.", "That's {n} happy visits now. Thank you for caring so much."],
      },
      gift: {
        lo: ["A {item}. Thank you, that's kind.", "That's a lovely {item}. I'll enjoy it slowly."],
        hi: ["A {item} from you? What a good day.", "Thank you for the {item}. I'll share the happiness."],
      },
      upkeep: {
        lo: ["The coins are running short. There's no hurry.", "I hear the upkeep is late. It will work out."],
        hi: ["Don't worry about the coins. We'll manage, as always.", "The park is patient. So am I."],
      },
      store: {
        lo: ["I'll rest in Storage. It sounds peaceful.", "Goodnight for now. I'll be here when you need me."],
        hi: ["I'll sleep well in Storage. Come for me soon.", "Rest well, and I will too. See you soon."],
      },
      withdraw: {
        lo: ["Good to see the park again.", "Thank you for bringing me back."],
        hi: ["I'm back. I dreamed of this place.", "Out at last, and glad to see you."],
      },
      release: {
        lo: ["Thank you for your care. I'll remember this place.", "I'll walk gently into the wide world. Thank you."],
        hi: ["Thank you for every quiet day. I will remember you.", "Goodbye for now, friend. The wind will carry you with me."],
      },
      shiny: {
        lo: ["How lovely, it gleams like water.", "That's a rare shine. How beautiful."],
        hi: ["Look how it sparkles. What a gift of a day.", "That shine is wonderful. Let's say hello gently."],
      },
      legend: {
        lo: ["An old and gentle presence is here.", "Something very old is listening. I feel humble."],
        hi: ["It feels like a calm sky. I'm glad we're here together.", "Such a quiet power. Stay beside me, friend."],
      },
    },

    // ---------------------------------------------------------------- Energetic: bouncy, quick, cheerful
    Energetic: {
      tap: {
        a: ["Hi! Hello! Did you want to play? Or just say hi?", "Oh! Hi! I'm full of energy, sorry, I always am.", "Yes? Is it time to run?"],
        b: ["Hey, you! Let's run laps! Or just stand here and be happy!", "You're here! I was about to burst!", "Hi hi hi! Today is the best day, I can tell."],
        c: ["You! Yes! Let's go! Anywhere! Right now!", "I was just thinking of you. And snacks. Mostly you!", "Best friend alert! Chase me, I dare you!"],
      },
      greet: {
        a: ["Hello! Good to see you! The park is so big, I love it!", "Hi! I ran around the whole park twice this morning.", "Welcome! Um, I'm excited, sorry."],
        b: ["You're back! I did laps all morning waiting!", "Hey! I missed you! Come and see what I can do!", "Welcome back! The park was too quiet without you!"],
        c: ["You're here! I knew it, I felt it, I did three flips!", "Finally! Let's go go go go go!", "My favourite day just began!"],
      },
      work: {
        a: ["A job! I'll do my best, really fast! Slowly too, if needed.", "Okay! Working! Is this how you do it?", "On it! I'll try not to get too excited."],
        b: ["Work time! I can do this in no time!", "Watch me go! This job's no match for me!", "This is fun! Can we do more after?"],
        c: ["Let's do this together! Fastest team in the park!", "I'm unstoppable today, and that's because of you!", "Job done in a flash! Then a race, okay?"],
      },
      rest: {
        a: ["Okay, resting. It's hard but I'll try.", "Short break! Then I'm running again, I promise.", "Resting! ...How long do I have to do this?"],
        b: ["Phew, a rest feels good after all that running.", "Resting! Wake me when something fun happens!", "Nap time. Dreams of racing, here I come."],
        c: ["Napping next to you is the best kind of resting.", "I'll sleep for five minutes! Maybe six! Then we play!", "Shh, I'm resting. I'm also planning tomorrow's game."],
      },
      weather: {
        a: ["Wow, {weather}! I wonder what it feels like to run in it!", "The {weather} is here! I'm a little excited, sorry.", "Hello, {weather}! Want to race?"],
        b: ["Great day for zooming around {park} in the {weather}!", "Look at the {weather}! Everything feels brand new!", "I don't mind the {weather} one bit. More running!"],
        c: ["Come on, let's run in the {weather} together!", "Best {weather} ever, since you're here!", "I'm going to race the {weather}! Watch me!"],
      },
      return: {
        a: ["We're back! What a trip! Thank you for bringing me.", "That was exciting! I ran the whole way, really.", "Home again! I'm ready for the next one!"],
        b: ["That was so much fun! Can we go again tomorrow?", "We're back! I have so many stories! Where to start?", "Home sweet home! I could run another hundred miles!"],
        c: ["What a ride! You and me, unstoppable!", "Best adventure ever! No, wait. The next one will be!", "We did it! High five! I mean, high paw!"],
      },
      return_retreat: {
        lo: ["We came back early! Smart! I can run in the park too!", "Short trip! We'll go farther next time!"],
        hi: ["We turned back in time! Great call! Next time, farther!", "Safe and sound! That's the best kind of trip!"],
      },
      return_tired: {
        lo: ["Whew, I'm wiped. I need a rest.", "I ran out of steam! A long nap, please."],
        hi: ["I'm wiped out, but it was great! Nap and then more?", "Can't move. Happy though. Very happy. Zzz."],
      },
      rescue: {
        lo: ["We found someone! I'm so glad!", "They're safe now! Yay! Quietly yay. Okay."],
        hi: ["We saved them! That's what teams do!", "I'm so proud of us! Heroes, that's what we are!"],
      },
      catch: {
        lo: ["A newcomer! Hi! Welcome! Don't be scared!", "Hello! New friend! Want to see the park?"],
        hi: ["A new friend! Let's give them the best welcome!", "Another one! The park gets better and better!"],
      },
      hatch: {
        lo: ["A baby! Hi, tiny one! Welcome!", "It hatched! Hello! Look at those tiny feet!"],
        hi: ["They hatched! I'll teach them everything, like running!", "Little one! I'll be your best racing buddy!"],
      },
      evolve_pre: {
        lo: ["Whoa, something is happening! I feel tingly!", "I'm glowing! Is that normal? I hope so!"],
        hi: ["It's happening! Watch me, watch me!", "Here I go! Hold my hand! Er, paw!"],
      },
      evolve: {
        lo: ["I'm different now! Look! I'm so much faster, maybe!", "New me! Let's see what I can do!"],
        hi: ["Ta-da! New me, same heart! Did you like it?", "I changed, but I'm still your friend! Race?"],
      },
      request: {
        lo: ["A happy visitor! Good job, everyone!", "Someone's smiling! That's a good sign!"],
        hi: ["The visitor's happy! We did it again!", "Another happy visitor! Team park for the win!"],
      },
      gift: {
        lo: ["A {item}! Thank you, thank you!", "Wow, a {item}! I'll eat it in one bite! Maybe two!"],
        hi: ["A {item}! You always know! Best friend award!", "Yay, a {item}! I'll share it. Maybe. A tiny bit!"],
      },
      upkeep: {
        lo: ["The coins are low? I'll run faster!", "Upkeep is late? That's okay, we'll handle it!"],
        hi: ["Short on coins? We'll fix it! I'll run errands!", "No problem, coins come and go. Let's keep going!"],
      },
      store: {
        lo: ["Storage? Okay! I'll wait, and nap a lot.", "See you soon! I'll be bored, but you'll be back!"],
        hi: ["Okay, I'll rest! But come and get me soon, promise!", "Storage for a bit! Save me a spot in the next game!"],
      },
      withdraw: {
        lo: ["I'm out! Hello again! What did I miss?", "Thanks for taking me out! I'm ready to run!"],
        hi: ["I'm back! I missed you! Let's play!", "Out of Storage! Time to run, run, run!"],
      },
      release: {
        lo: ["Thank you for the days here! I'll remember them!", "Off I go! The wide world is calling. Thank you!"],
        hi: ["I'll never forget our games! Thank you for everything!", "I'll run far, but I'll always carry you with me!"],
      },
      shiny: {
        lo: ["Whoa! It's shiny! It's so sparkly!", "Look at that glow! Wow!"],
        hi: ["A sparkle! Let's go and say hi right now!", "It glitters! You're lucky and so am I!"],
      },
      legend: {
        lo: ["Whoa, something huge and quiet is here!", "That's a legend! I'll be good. Mostly."],
        hi: ["A legend! You and me, we're witnessing it!", "Whoa! I'm so proud we got to see it!"],
      },
    },

    // ---------------------------------------------------------------- Shy: soft, hesitant, brave in small steps
    Shy: {
      tap: {
        a: ["Oh... hello. I didn't see you there.", "Um... yes? Hello.", "H-hi. Is it all right if I stay quiet?"],
        b: ["Oh, hello. I'm glad it's you.", "Hi... I was hoping you'd come by.", "Um, hello. I'm feeling a little braver today."],
        c: ["You came! I'm so happy... really.", "Hi! I'm not hiding. Look, no hiding at all!", "I like it when you stop by. It makes me feel safe."],
      },
      greet: {
        a: ["Oh... hello. Welcome back, I think.", "Hi. Um, the park is nice. I like the quiet corners.", "Good day. I'll stay over here, if that's okay."],
        b: ["Hello! I... saved you a seat. If you want it.", "Welcome back. I was a little bit worried.", "You're back. I'm happy to see you."],
        c: ["You're here! I wasn't hiding, I swear. Okay, a little.", "Welcome home! I missed you so much.", "Hi! I waited right here. It was worth it."],
      },
      work: {
        a: ["I'll try. If I make a mistake, I'm sorry.", "Um, I'll do the job... quietly.", "All right. I'll start. Please don't watch too closely."],
        b: ["I think I'm getting better at this job.", "It's calm work. I like that.", "I'll do my best. I don't mind if you watch."],
        c: ["I'm good at this now. Watch! Okay, maybe not too closely.", "Working with you nearby makes me brave.", "I did it! It went really well, didn't it?"],
      },
      rest: {
        a: ["I'll just rest here, if that's okay.", "A quiet spot... thank you.", "Resting. I hope nobody minds."],
        b: ["A quiet nap in the corner is perfect.", "I'm resting. It's cosy here.", "I feel safe here. Thank you."],
        c: ["I can sleep with you near. That's rare for me.", "Resting next to you... that's all I need.", "Stay close, please. Not too close. Okay, closer."],
      },
      weather: {
        a: ["The {weather} is... kind of nice. I think.", "Um, the {weather}. I hope it's not too loud.", "I'm watching the {weather} from over here."],
        b: ["I like the {weather}. It hides me a little.", "The {weather} makes {park} feel cosy.", "It's quiet in the {weather}. I like that."],
        c: ["The {weather} is lovely. Come and stand with me?", "I'm not afraid of the {weather} when you're here.", "Let's watch the {weather} together. I don't mind."],
      },
      return: {
        a: ["We're back. Thank you for bringing me along.", "That was... a lot. I'm glad to be home.", "I stayed close. Thank you for waiting for me."],
        b: ["We made it back. I was brave a few times!", "Thank you for taking care of me out there.", "I'm glad we're home. It was a good trip, though."],
        c: ["I wasn't scared, because you were there. Really!", "We're back! I saw so much, and you made it easy.", "Best trip. Don't tell anyone I said it so loudly."],
      },
      return_retreat: {
        lo: ["We came back. That's fine. I'm glad.", "It's good we went home. I was a bit scared."],
        hi: ["We went home in time. I'm proud of us.", "It's okay to go home. I'm happy we did."],
      },
      return_tired: {
        lo: ["I'm so tired. Please let me rest.", "That was too much. I need quiet."],
        hi: ["I'm tired, but happy. Stay with me while I rest?", "That was long. I'm glad you stayed close."],
      },
      rescue: {
        lo: ["I'm glad they're safe. Um, very glad.", "They needed help. I'm happy we found them."],
        hi: ["We did a good thing together, didn't we?", "I'm so glad I was with you. I felt brave."],
      },
      catch: {
        lo: ["Oh... hello, newcomer. I'm shy too.", "Welcome. It's all right. Everyone is kind here."],
        hi: ["A new friend... I'll be gentle with them.", "I'll show them the quiet corners. They'll like them."],
      },
      hatch: {
        lo: ["Oh... a baby. So small. Hello.", "Hello, little one. I'll be quiet, so you can sleep."],
        hi: ["Hello, little one. I'll look after you. Quietly.", "They're so tiny. I want to keep them safe."],
      },
      evolve_pre: {
        lo: ["Um... something is happening. I feel odd.", "I'm a bit scared. But also curious."],
        hi: ["Please stay near me. It's a little scary.", "I'm changing! Hold on to me, please."],
      },
      evolve: {
        lo: ["I'm... different. Is that okay?", "A new form. I hope everyone likes it."],
        hi: ["I feel braver, somehow. Thank you for staying.", "It's still me, just a new shape. Do you like it?"],
      },
      request: {
        lo: ["Someone left happy. That's really nice.", "A visitor smiled. I saw it from over here."],
        hi: ["The visitor was happy. We did it together.", "I'm glad you do this for the park. I'm proud of you."],
      },
      gift: {
        lo: ["Oh... a {item}? For me? Thank you.", "A {item}. That's very kind of you."],
        hi: ["A {item}! You remembered I like it. Thank you!", "Thank you for the {item}. It made my day."],
      },
      upkeep: {
        lo: ["Um, I think the coins are short. Only a bit.", "The upkeep's late. It'll be okay, won't it?"],
        hi: ["The coins are low, but I trust you. We'll be fine.", "Coins are short. I'll be patient. And a bit brave."],
      },
      store: {
        lo: ["Oh, Storage. Is it quiet there? I like quiet.", "Goodbye for now. I'll wait quietly."],
        hi: ["I'll miss you. Come and get me soon?", "I'll rest well. Thinking of you."],
      },
      withdraw: {
        lo: ["Hello again... it's good to be out.", "Thank you for taking me out."],
        hi: ["I'm back! I missed this place. And you.", "It's so good to see you. Really."],
      },
      release: {
        lo: ["Thank you for being kind to me. I'll remember.", "I'll be okay out there. Thank you."],
        hi: ["Thank you for helping me be brave. I won't forget.", "I'll think of you every day. Take care."],
      },
      shiny: {
        lo: ["It's so sparkly. And a little shy, like me.", "Oh... it shines. How lovely."],
        hi: ["Look at that shine. I'm glad we saw it together.", "It's beautiful. Can we say hello? Quietly?"],
      },
      legend: {
        lo: ["That presence is very big. I'll stay behind you.", "It feels old and kind. I'm a bit nervous."],
        hi: ["I'm a little scared, but with you I'm okay.", "I'll hold on to your side. It's wonderful and big."],
      },
    },

    // ---------------------------------------------------------------- Protective: watchful, steady, caring
    Protective: {
      tap: {
        a: ["Hello. All clear here, in case you wondered.", "Yes? I'm on watch, but I'm happy to listen.", "Greetings. Is something wrong? No? Good."],
        b: ["Hello, friend. All's quiet. I checked the fence twice.", "I'm glad you came. I'd rather have you close.", "Need anything? I'm right here."],
        c: ["There you are. I was worried. No, I wasn't. Okay, a little.", "Stay near me. I like keeping you in sight.", "You're safe with me. Always. Now, what's the plan?"],
      },
      greet: {
        a: ["Good day. The park is secure, as far as I can tell.", "Welcome. I'll keep watch while you settle in.", "Hello. I walked the borders this morning. Quiet."],
        b: ["Welcome back. Everything is safe, I made sure.", "You're home. Good. I like it when everyone is here.", "Hello. I kept a close eye on things for you."],
        c: ["You're back! The park was fine. I was just missing you.", "Welcome home. I'd walk any border for you.", "At last. Now everything is exactly where it should be."],
      },
      work: {
        a: ["I'll take this job seriously. You can count on me.", "A duty. Understood, I'll see it through.", "I'll start. Tell me if I should change anything."],
        b: ["A solid job. I'll keep things safe and steady.", "I'll make sure it gets done right.", "Leave it to me. I'll look after the details."],
        c: ["Nobody does this job better, and you know it.", "I'm on it. You rest, I've got everything covered.", "Duty with a friend. Can't beat that."],
      },
      rest: {
        a: ["I'll rest, but I'll keep one eye open.", "A short break. I'll stay alert.", "Resting. All quiet, thank you."],
        b: ["Rest is part of the job. I'll sleep lightly.", "A good rest, and I'll be ready for anything.", "I'll rest here by the path. Just in case."],
        c: ["I can finally sleep deeply. You're safe, so I am too.", "Rest well, friend. I'll still hear you if you call.", "With you nearby, I can truly rest."],
      },
      weather: {
        a: ["The {weather} is nothing to worry about.", "I'll check {park} in the {weather}. Just a habit.", "The {weather} is here. I'm keeping an eye on it."],
        b: ["Don't worry about the {weather}. I'll keep everyone safe.", "The {weather} doesn't scare me. Stay close, if you like.", "I checked on everyone in the {weather}. All fine."],
        c: ["The {weather} is no match for us. Let's enjoy it.", "Stay by me in the {weather}. Always.", "Come on, we can walk in the {weather}. I've got you."],
      },
      return: {
        a: ["We're back safely. That's what counts.", "Everyone made it home. Good.", "A solid trip. I'm glad everyone is fine."],
        b: ["Everyone's home safe. That's my favourite ending.", "We did well out there. I'm glad I could help.", "Home again. {park} is a good place to protect."],
        c: ["We're home. You were great out there, friend.", "Nothing got past us. Not with the two of us.", "A good trip. Next time I'll carry the berries too."],
      },
      return_retreat: {
        lo: ["We turned back. Safety first, always.", "A wise retreat. Everyone's fine."],
        hi: ["We retreated safely. I'm proud of that decision.", "Safe is good. The trail will still be there tomorrow."],
      },
      return_tired: {
        lo: ["I'm worn out. I need a proper rest.", "That was a lot. I need quiet to recover."],
        hi: ["Tired, but everyone's home. That's a win.", "Let me rest, and then I'll watch the park again."],
      },
      rescue: {
        lo: ["They're safe now. That's what matters.", "We got there in time. I'm glad."],
        hi: ["We make a good team. They're safe because of us.", "I'd do it again, as long as it's with you."],
      },
      catch: {
        lo: ["Welcome. You're safe here. I'll watch the gate.", "A newcomer. Don't worry, nobody will hurt you here."],
        hi: ["A new friend. I'll make sure they feel safe.", "Another one to look after. I like that."],
      },
      hatch: {
        lo: ["A newborn. I'll keep watch over the nest.", "Welcome, small one. You're safe here."],
        hi: ["A baby! I'll protect them with all I've got.", "Look at them. We'll keep them safe, you and me."],
      },
      evolve_pre: {
        lo: ["I feel strange. Stay back a little, just in case.", "Something is changing. I'll be fine."],
        hi: ["Stay with me. I'll be stronger in a moment.", "I'm changing. I'll protect you better after this."],
      },
      evolve: {
        lo: ["A new form. I hope I can be of more help.", "I'm stronger now. I'll use it carefully."],
        hi: ["Stronger now, but only so I can protect you better.", "New shape, same promise. I'm here for you."],
      },
      request: {
        lo: ["A visitor is satisfied. Good work.", "The visitor left safe and happy. Good."],
        hi: ["Another happy visitor. The park is in good hands.", "Well done. I'm proud to guard a park like this."],
      },
      gift: {
        lo: ["A {item}. Thank you. That's thoughtful.", "I accept the {item}. It's much appreciated."],
        hi: ["A {item} from you? Now I owe you one.", "Thank you for the {item}. I'll guard it well. After I eat it."],
      },
      upkeep: {
        lo: ["The coins are short. I'll keep watch on the budget.", "Upkeep is late. It's a small problem, we can fix it."],
        hi: ["We're low on coins, but we'll find a way.", "Short on coins? We've handled worse. I'm with you."],
      },
      store: {
        lo: ["Understood. I'll rest in Storage until needed.", "I'll stay safe in Storage. Call me when you need me."],
        hi: ["I'll guard your dreams from Storage. See you soon.", "Rest easy. I'll be back before you know it."],
      },
      withdraw: {
        lo: ["Back on duty. Thank you.", "It's good to be back in the park."],
        hi: ["I'm back. Did anything happen while I was away?", "Back at your side. That's where I belong."],
      },
      release: {
        lo: ["I'll miss the park. Thank you for your care.", "Be safe, all of you. I'll remember this place."],
        hi: ["Take care of each other. I'll remember every one of you.", "I'll watch over you from the wild. Goodbye for now."],
      },
      shiny: {
        lo: ["A shiny newcomer. It looks harmless. Welcome.", "That's quite a glow. I'll keep it in sight."],
        hi: ["A shiny one. Let's welcome it properly.", "What a beautiful shine. It will be safe with us."],
      },
      legend: {
        lo: ["A great presence is near. I'm on guard, respectfully.", "Something powerful and calm is here. Stay close."],
        hi: ["A legend. I'll stand beside you, whatever happens.", "Such a power, and so gentle. We'll be fine together."],
      },
    },
  };

  /** Lines about the favourite partner, said by another resident (tier 1+) one time in a few taps and greetings: {partner} is its name. */
  const ABOUT_PARTNER = {
    Curious: ["Have you talked to {partner} today? They know a lot.", "{partner} told me a secret about {park}. I'm not telling."],
    Calm: ["{partner} is a good friend of yours, isn't it? I can tell.", "I like how {partner} walks beside you."],
    Energetic: ["{partner} and I raced earlier! Okay, I lost. Barely!", "Is {partner} coming along next time? Say yes!"],
    Shy: ["{partner} is nice to me. I think they like you a lot.", "I saw {partner} wait for you. That was sweet."],
    Protective: ["{partner} watches over you well. I approve.", "I'll help {partner} keep things safe, if you want."],
  };

  /** The weather kinds of the park's weather ids (biomes.js), the words {weather} becomes, and a pool of lines for each (any voice, a warm tone). */
  const WEATHER_KIND = {
    sun: "sun",
    breeze: "sun",
    sunbeams: "sun",
    clear: "sun",
    still: "sun",
    static: "sun",
    drizzle: "rain",
    rain: "rain",
    drip: "rain",
    mist: "fog",
    fog: "fog",
    snow: "cold",
    flurry: "cold",
    blizzard: "cold",
    draft: "cold",
    storm: "storm",
    heat: "heat",
  };
  const WEATHER_WORD = { sun: "sunshine", rain: "rain", fog: "fog", cold: "cold air", storm: "storm", heat: "heat" };
  const WEATHER = {
    sun: ["Warm light on the grass. A very good day.", "The sunshine makes everything feel kind.", "Sunny days are made for slow walks."],
    rain: ["Rain is tapping on the leaves like a small song.", "Everything smells fresh after rain.", "The rain makes puddles. Puddles are wonderful."],
    fog: ["Fog turns the park into a soft secret.", "Everything looks quiet in the fog.", "The fog hides the far corners. They'll be waiting later."],
    cold: ["The cold air is sharp, but it's clean.", "Cold air makes the park sparkle.", "It's a crisp day. Bring a warm thought."],
    storm: ["That rumble is far away. We're safe here.", "A storm! Listen to the sky.", "Storms pass. The park will be fresh afterwards."],
    heat: ["It's warm. Shade and a sip of water will help.", "The heat is slow and heavy. Let's go gently.", "A hot day. The shade is a gift."],
  };

  /** One flavour pair per type (used one time in four on a tap, a greeting, a rest or a job). Type ids are the lowercase ones of the Pokédex data. */
  const TYPES = {
    normal: ["I like ordinary days. They are the best ones.", "Nothing fancy today, and that's perfect."],
    fire: ["I feel warm just standing here.", "A little spark keeps me going."],
    water: ["I can almost hear a stream somewhere.", "A drop of water on my nose is a good sign."],
    grass: ["The leaves are whispering today.", "I feel taller when the sun hits the grass."],
    electric: ["My fur is a little tingly. Must be the air.", "I can feel a spark waiting to jump."],
    ice: ["A cool breeze suits me fine.", "The frost on the grass is pretty."],
    fighting: ["I did a few stretches. Strong and steady.", "A little practice makes the day better."],
    poison: ["Careful, I'm a little prickly. But a kind one.", "I like the sharp smell of herbs."],
    ground: ["The earth feels warm under my feet.", "I love the sound of soil under my steps."],
    flying: ["I keep looking up. The sky is wide today.", "The wind is good. I might flap about."],
    psychic: ["I felt that thought before you said it. Maybe.", "My mind feels quiet and clear today."],
    bug: ["Something small is humming nearby.", "I met a very interesting leaf."],
    rock: ["Steady as a stone. That's me.", "I like to sit still and think about mountains."],
    ghost: ["A little shiver, but the friendly kind.", "The shadows here are gentle today."],
    dragon: ["I feel something big and calm inside.", "The sky feels very old and wide today."],
    dark: ["The shade under that tree is just right.", "I like the quiet that comes at dusk."],
    steel: ["My shine is a little extra today.", "Sturdy and bright. That's the spirit."],
    fairy: ["I hear tiny bells. Maybe it's the flowers.", "There's glitter in the air today. I'm sure of it."],
  };

  /** A few species with lines of their own (the starters of the park, and two favourites), by Pokédex number; they win over the type lines. */
  const SPECIES = {
    1: ["The bulb on my back likes the sunshine.", "I feel it growing. A little more every day."],
    4: ["My tail flame is steady today.", "Warm hands, warm heart. That's me."],
    7: ["I tucked into my shell for a second. It's cosy.", "A splash in the pond would be perfect."],
    25: ["My cheeks are tingling. Good sign.", "Zap! Just a little one. Sorry."],
    133: ["I wonder who I'll become. For now, I'm happy.", "My fluffy tail is excellent for naps."],
    152: ["I wave my leaf. It smells like spring.", "The leaf on my head loves a gentle day."],
    155: ["The fire on my back is just warm, not scary.", "I curl up when I'm cosy. Like now."],
    158: ["Chomp! Just kidding. Mostly friendly.", "I love the splashy parts of the park."],
    252: ["I'm quick but calm. Like a leaf in the wind.", "I climbed a tree earlier. The view was good."],
    255: ["Peep! I'm warm and fluffy. And brave.", "I keep my little flame warm for you."],
    258: ["Mud is the best. Don't tell the others.", "My fin senses the weather. Rain soon, maybe."],
    387: ["A little sprout grows on my back. Hello!", "I like standing in the sun to grow."],
    390: ["My tail flame wobbles when I'm happy.", "I'm sure I can climb that tree. Watch."],
    393: ["I'm very proud. I'm also very small.", "I like the cold water best."],
    495: ["I walk with my head up, and sunshine helps.", "Calm and elegant. That's the plan."],
    498: ["Hm, snort. I'm warm and happy.", "A warm belly is a happy belly."],
    501: ["I polish my shell every morning.", "I'm brave. Mostly. Sometimes. Today, yes."],
  };

  /**
   * The bond moments: MOMENTS[personality][tier]. 3 or 4 lines, 30 to 60 words in all. "~" starts a narration line (the scene), the others
   * are said by the resident. {name} is its nickname or species.
   */
  const MOMENTS = {
    Curious: {
      1: [
        "~{name} tilts its head and studies your face for a long moment.",
        "I used to wonder what you were thinking. Now I just like being near you.",
        "Can I follow you around a little today? I want to see what you see.",
      ],
      2: [
        "~{name} brings you a small, odd stone and sets it carefully at your feet.",
        "I found it just for you. It's nothing special, but it reminded me of you.",
        "Everything out here is more interesting when we look at it together.",
      ],
      3: [
        "~{name} sits close, shoulder to shoulder, watching the sky with you.",
        "I still have a thousand questions. The best one is why I'm so happy.",
        "Never mind. I think I already know the answer. Thank you, truly.",
      ],
    },
    Calm: {
      1: [
        "~{name} breathes out slowly and settles down beside you.",
        "It is quiet when you are near. I like that.",
        "Stay as long as you want. There is no hurry here.",
      ],
      2: [
        "~A light breeze moves through the grass, and {name} closes its eyes, content.",
        "I used to keep my distance. Now I keep a space for you beside me.",
        "Whatever the day brings, this moment is already good.",
      ],
      3: [
        "~{name} leans against you, calm as still water.",
        "Some friendships are loud. Ours is the kind that rests easily.",
        "I trust you with every quiet part of me. Thank you for waiting.",
      ],
    },
    Energetic: {
      1: [
        "~{name} bounces on the spot, then tries very hard to hold still.",
        "Okay! Okay. I like you! I wanted to say it before I lost my nerve!",
        "Race you to the gate! Or we can just walk. Walking is good too.",
      ],
      2: [
        "~{name} spins in a circle and finishes with a proud, wobbly pose.",
        "Did you see? I practised that for you! Many times, actually!",
        "You make every day feel like the start of a good game.",
      ],
      3: [
        "~{name} leaps up, lands beside you, and grins from ear to ear.",
        "Best friends! That's what we are, right? Say yes, say yes!",
        "Wherever you go, I'm racing you there. I'll even let you win once.",
      ],
    },
    Shy: {
      1: [
        "~{name} peeks out from behind you, then steps a little closer.",
        "I... I'm not good at saying things. But I'm glad you're here.",
        "Is it okay if I stay near you for a while?",
      ],
      2: [
        "~{name} stands beside you without hiding for the first time.",
        "I used to run when anyone looked at me. With you, I don't want to.",
        "Thank you for being patient. It means a lot, really.",
      ],
      3: [
        "~{name} presses gently against your side, eyes bright.",
        "I'm still shy. But around you, I feel brave.",
        "I'll always be right here. You don't even have to ask.",
        "Please keep being you. I'll keep being braver.",
      ],
    },
    Protective: {
      1: [
        "~{name} looks around the park, then back at you, and nods once.",
        "I checked the path. All clear. You can relax a little.",
        "I'll keep an eye out. It's nothing, it's just what I do.",
      ],
      2: [
        "~{name} steps between you and the open field, steady and sure.",
        "Nothing here will bother you. I made sure of it.",
        "You trusted me with your safety. I take that seriously, and gladly.",
      ],
      3: [
        "~{name} sits close and finally lets its guard down.",
        "I always watch for danger. Tonight I'd like to just watch the stars with you.",
        "You are my family now. Thank you for letting me be yours.",
      ],
    },
  };

  /** The history line the moment of a tier writes (the first time it is reached) and the title of its popup. */
  const HISTORY = { 1: "Became friends with the player", 2: "Became close friends with the player", 3: "Became best friends with the player" };

  return { PERSONALITIES, EVENTS, GROUPS, groupOf, VOICES, ABOUT_PARTNER, WEATHER_KIND, WEATHER_WORD, WEATHER, TYPES, SPECIES, MOMENTS, HISTORY };
})();
