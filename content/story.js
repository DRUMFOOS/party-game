module.exports = {
  adventures: [
    {
      title: "The Tidebound Lighthouse",
      intro: "A storm has trapped your party at Marta the keeper's lighthouse. Light the beacon before midnight, then escape at moonrise, when low tide exposes the causeway. Marta's notes are pinned everywhere: copper bells drive off tide-eels; a blue lamp flame means clean air and a green flame means poison gas; left-handed Marta ties safe knots left-over-right and maintains the left-hand rail; clear pine oil burns blue, while greenish oil is spoiled; and speckled red mushrooms are never food. Her signal chart says three short blasts mean 'safe harbour'.",
      scenarios: [
        {
          text: "The flooded causeway teems with tide-eels. A copper bell hangs on the gatepost, exactly as Marta's note described.",
          options: [
            { text: "Swim quickly and hope the eels are full", grade: 0, result: "They were not full. The eels drag you under in seconds.", effect: null },
            { text: "Ring the copper bell, wait for the eels to flee, then wade across carrying the bell", grade: 3, result: "The bell's note sends every eel wriggling away. You cross dry-ish and keep the bell.", effect: { type: "item", label: "Copper Bell", duration: null } },
            { text: "Throw stones to distract them and dash across", grade: 2, result: "Most eels chase the splashes, but one nips your ankle as you reach the steps.", effect: { type: "wound", label: "Eel-nipped ankle", duration: 3 } },
            { text: "Wade slowly so you do not startle them", grade: 1, result: "Slow is just bite-sized. You haul yourself out bleeding from a dozen bites.", effect: { type: "wound", label: "Eel bites", duration: 6 } }
          ]
        },
        {
          text: "The lighthouse door is held by Marta's rope knot, looped left-over-right. A frayed powder keg sits beside it.",
          options: [
            { text: "Untie the left loop first, as Marta tied it", grade: 3, result: "The knot slips open exactly as designed. The door swings wide.", effect: null },
            { text: "Burn through the rope with a match", grade: 0, result: "The flame finds the powder keg. The door opens, and so does the wall, and so do you.", effect: null },
            { text: "Cut the rope with your pocketknife", grade: 2, result: "It works, but the snapping rope whips your hand raw.", effect: { type: "wound", label: "Rope-whipped hand", duration: 2 } },
            { text: "Yank the right-hand end as hard as you can", grade: 1, result: "The knot locks tighter and the door slams on your fingers. You eventually squeeze through a window.", effect: { type: "wound", label: "Crushed fingers", duration: 5 } }
          ]
        },
        {
          text: "Inside, two stairs await. Your lamp burns blue toward the upper stairs and sickly green toward the cellar.",
          options: [
            { text: "Head for the cellar; supplies are always in cellars", grade: 1, result: "Poison gas. You crawl back up retching, lungs burning for hours.", effect: { type: "curse", label: "Gas-burned lungs", duration: 5 } },
            { text: "Follow the blue flame upstairs", grade: 3, result: "Clean air, just as Marta's note promised. The upper hall is safe.", effect: null },
            { text: "Hold your breath and sprint through the cellar", grade: 2, result: "You grab a tin of biscuits but inhale enough gas to stagger.", effect: { type: "wound", label: "Dizzy from gas", duration: 2 } },
            { text: "Light a candle to see the cellar better", grade: 0, result: "The gas ignites. Marta will need a new cellar, and you will need a new everything.", effect: null }
          ]
        },
        {
          text: "Marta's desk drawer holds a brass tide key, guarded by a spring trap lined with eel teeth. Thick work gloves hang beside the desk.",
          options: [
            { text: "Grab the key bare-handed, fast", grade: 1, result: "The trap snaps shut on your wrist. You wrench free, badly torn, and the key drops behind the desk.", effect: { type: "wound", label: "Trap-torn wrist", duration: 6 } },
            { text: "Reach in slowly and feel around the teeth", grade: 2, result: "You get the key, but the teeth rake your forearm on the way out.", effect: { type: "wound", label: "Raked forearm", duration: 3 } },
            { text: "Smash the drawer with a chair", grade: 0, result: "The trap was wired to a powder charge. The desk, key, and you are thoroughly smashed.", effect: null },
            { text: "Put on the thick gloves, then take the key", grade: 3, result: "The teeth bite glove, not you. The Brass Tide Key is yours.", effect: { type: "item", label: "Brass Tide Key", duration: null } }
          ]
        },
        {
          text: "You are starving. The kitchen offers plain bread, dried fish, and a stew of speckled red mushrooms.",
          options: [
            { text: "Eat the plain bread and dried fish", grade: 3, result: "Boring, safe, and exactly what Marta stocked. You feel human again.", effect: { type: "heal", label: "Fed and steady", duration: 3 } },
            { text: "Try just a spoonful of the mushroom stew", grade: 1, result: "One spoonful is plenty. The room tilts and your stomach declares war.", effect: { type: "curse", label: "Mushroom sickness", duration: 5 } },
            { text: "Eat the stew but pick out the speckled caps", grade: 2, result: "The broth still carries the poison. You are queasy but upright.", effect: { type: "wound", label: "Queasy stomach", duration: 2 } },
            { text: "Eat a full bowl; Marta would not keep poison", grade: 0, result: "Marta kept it as rat poison. It works on larger mammals too.", effect: null }
          ]
        },
        {
          text: "The spiral stairs are missing steps. The left-hand rail is polished and solid; the right rail is grey with rot.",
          options: [
            { text: "Hug the left wall and trust Marta's left rail", grade: 3, result: "The rail she maintained holds firm. You climb safely.", effect: null },
            { text: "Use the right rail; it is closer to the wall", grade: 1, result: "It crumbles. You fall a full turn of stairs onto your shoulder.", effect: { type: "wound", label: "Wrenched shoulder", duration: 5 } },
            { text: "Jump the missing steps two at a time", grade: 2, result: "You make it, mostly, landing hard enough to twist a knee.", effect: { type: "wound", label: "Twisted knee", duration: 3 } },
            { text: "Climb the outside of the stairwell over the drop", grade: 0, result: "One wet stone later, the drop wins.", effect: null }
          ]
        },
        {
          text: "A gull the size of a dog guards its nest on the landing, wings spread, beak aimed at your eyes. Crumbs from your bread are in your pocket.",
          options: [
            { text: "Wave your arms and shout to scare it off", grade: 1, result: "It is not scared. It is motivated. You retreat with a gashed scalp.", effect: { type: "wound", label: "Gull-gashed scalp", duration: 4 } },
            { text: "Scatter the crumbs away from the nest and slip past", grade: 3, result: "The gull chooses lunch over war, and even follows you hoping for more.", effect: { type: "ally", label: "Hungry Gull", duration: 4 } },
            { text: "Push past quickly with your coat over your head", grade: 2, result: "You get through, minus some coat and a little ear.", effect: { type: "wound", label: "Pecked ear", duration: 2 } },
            { text: "Grab the gull and throw it out the window", grade: 0, result: "You grab it. Its mate grabs you. The window is involved, but not as planned.", effect: null }
          ]
        },
        {
          text: "In the storeroom, seawater drips onto powder barrels. A sack of dry sand and a bucket of seawater stand nearby.",
          options: [
            { text: "Douse the barrels with seawater to keep them cool", grade: 1, result: "Wet powder smoulders and spits. You escape with singed eyebrows and a burn.", effect: { type: "wound", label: "Powder burn", duration: 4 } },
            { text: "Roll the barrels downhill toward the door", grade: 2, result: "One barrel cracks and bruises your shin badly, but nothing ignites.", effect: { type: "wound", label: "Bruised shin", duration: 3 } },
            { text: "Cover the drip with dry sand and move the barrels uphill, one by one", grade: 3, result: "Dry, stable, and safe. Marta would approve of the housekeeping.", effect: null },
            { text: "Test a barrel with a lit match to see if it is still good", grade: 0, result: "It was still good. Briefly, so were you.", effect: null }
          ]
        },
        {
          text: "The lamp room door is locked with a brass tide lock. Wind howls around the gallery outside the window.",
          options: [
            { text: "Climb around the outside gallery to the lamp room window", grade: 2, result: "The wind nearly takes you twice, and the railing cuts your palm, but you get in.", effect: { type: "wound", label: "Cut palm", duration: 3 } },
            { text: "Unlock it with the Brass Tide Key", grade: 3, requires: "Brass Tide Key", result: "The key turns like it was oiled yesterday. The lamp room is yours.", effect: null },
            { text: "Blast the lock off with a pinch of powder", grade: 0, result: "The pinch was optimistic. The lock, door, and you all leave at speed.", effect: null },
            { text: "Shoulder-charge the door until something gives", grade: 1, result: "Something gives: your collarbone. The door eventually gives too.", effect: { type: "wound", label: "Cracked collarbone", duration: 6 } }
          ]
        },
        {
          text: "Three oil cans sit by the lamp: clear oil that smells of pine, greenish oil, and a can with no label that fizzes faintly.",
          options: [
            { text: "Fill the lamp with the greenish oil", grade: 1, result: "Spoiled oil fills the room with green, choking smoke. You drain it, coughing blood-flecked spit.", effect: { type: "curse", label: "Smoke-choked", duration: 4 } },
            { text: "Mix all three; more oil is more light", grade: 0, result: "The fizzing can was not oil. The lamp becomes a brief, memorable sun.", effect: null },
            { text: "Fill the lamp with the clear pine oil and keep the can", grade: 3, result: "It catches with a clean blue flame, exactly as Marta's note said.", effect: { type: "item", label: "Pine Oil", duration: null } },
            { text: "Use the unlabelled fizzing can, carefully", grade: 2, result: "It burns wild and spits sparks onto your sleeve before you smother it.", effect: { type: "wound", label: "Spark-burned arm", duration: 3 } }
          ]
        },
        {
          text: "The great lens will not rotate; its gear is rusted stiff. A plaque reads: 'Oil the gear, turn clockwise, never force.'",
          options: [
            { text: "Force the gear with a crowbar", grade: 1, result: "Teeth snap off the gear and one embeds in your thigh. The lens turns, grinding.", effect: { type: "wound", label: "Gear-tooth wound", duration: 5 } },
            { text: "Turn it counter-clockwise to loosen it", grade: 2, result: "It jams worse, then frees with a lurch that sprains your wrist.", effect: { type: "wound", label: "Sprained wrist", duration: 3 } },
            { text: "Oil the gear with Pine Oil and turn it clockwise", grade: 3, requires: "Pine Oil", result: "The lens begins its slow, majestic sweep. The beacon lives.", effect: null },
            { text: "Spin the lens by hand as fast as you can", grade: 0, result: "The counterweight cable snaps and the mechanism takes you with it.", effect: null }
          ]
        },
        {
          text: "A ship is approaching the rocks. The fog horn lever is ready, and Marta's chart says three short blasts mean 'safe harbour'.",
          options: [
            { text: "Sound one long blast", grade: 2, result: "The ship hesitates, scrapes a rock, but turns away. The horn's recoil bruises your ribs.", effect: { type: "wound", label: "Bruised ribs", duration: 3 } },
            { text: "Sound three short blasts", grade: 3, result: "The ship answers with three short blasts and steers for the safe channel.", effect: null },
            { text: "Wave a lantern from the gallery instead", grade: 1, result: "The ship mistakes your waving for a channel marker and nearly wrecks; falling debris injures you.", effect: { type: "wound", label: "Debris cut", duration: 4 } },
            { text: "Sound the horn continuously until it breaks", grade: 0, result: "The pressure tank ruptures. The ship is saved; the horn operator is not.", effect: null }
          ]
        },
        {
          text: "Below, the hall has flooded again and tide-eels swirl around the stairs. Marta's voice calls from a side room: she is trapped by a fallen beam.",
          options: [
            { text: "Ring the Copper Bell to clear the eels, then go to Marta", grade: 3, requires: "Copper Bell", result: "The eels scatter. You reach Marta, who grips your arm like a lifeline.", effect: { type: "ally", label: "Keeper Marta", duration: null } },
            { text: "Swim to Marta as fast as you can", grade: 1, result: "You reach her half-eaten. She hauls you in by your collar.", effect: { type: "wound", label: "Severe eel bites", duration: 6 } },
            { text: "Throw dried fish to distract the eels and wade", grade: 2, result: "It mostly works. One eel takes a souvenir bite of calf.", effect: { type: "wound", label: "Bitten calf", duration: 3 } },
            { text: "Wait for the water to drain on its own", grade: 0, result: "It rises instead, and the side room fills. Neither of you gets out.", effect: null }
          ]
        },
        {
          text: "Marta is pinned by a beam tied off with her own left-over-right knot. The beam creaks; the tide clock says moonrise is minutes away.",
          options: [
            { text: "Untie the left loop first, then lever the beam up together", grade: 3, result: "The knot releases, the beam lifts, and Marta stands, furious at the storm and grateful to you.", effect: { type: "heal", label: "Marta's field dressing", duration: 3 } },
            { text: "Cut every rope at once", grade: 1, result: "The beam drops further before you catch it, crushing your foot.", effect: { type: "wound", label: "Crushed foot", duration: 5 } },
            { text: "Drag Marta out from under the beam", grade: 2, result: "She is free, but the beam scrapes you both raw.", effect: { type: "wound", label: "Scraped and bruised", duration: 3 } },
            { text: "Leave her; the causeway will not wait", grade: 0, result: "You run alone into the dark, misjudge the flooded steps, and the tide takes you. Marta deserved better.", effect: null }
          ]
        },
        {
          text: "FINAL: Moonrise. The beacon sweeps the sea, the ship is safe, and low tide has exposed the causeway, just as Marta's chart promised. High tide returns within the hour.",
          options: [
            { text: "Cross the causeway now, together, while it is exposed", grade: 3, result: "You cross under the moon with the beacon at your backs. Every survivor reaches shore: the adventure ends in dawn and hot tea.", effect: null },
            { text: "Wait until dawn to cross in daylight", grade: 0, result: "By dawn the causeway is under six feet of water and the storm returns. Nobody crosses, ever.", effect: null },
            { text: "Cross now, but stop halfway to loot a wreck", grade: 2, result: "You grab a silver candlestick and a sprained ankle as the tide laps your heels, but you make shore.", effect: { type: "wound", label: "Tide-chased sprain", duration: 3 } },
            { text: "Swim beside the causeway to save time", grade: 1, result: "The eels remember you. You crawl ashore more bite than person, but alive as the story ends.", effect: { type: "wound", label: "Final eel mauling", duration: 6 } }
          ]
        }
      ]
    },
    {
      title: "The Last Train to Cinder Canyon",
      intro: "Your party rides the last train to Cinder Canyon ahead of a sandstorm. Conductor Rosa, in her blue scarf, chalked the rules in every car: the blue cord calls the conductor, the red cord is emergency brakes and must never be pulled on a cliff; purple cactus fruit is ripe and safe, green fruit is poison; a silver whistle scares off coyotes; desert tortoises walk toward underground water; vultures circle carrion, not water; and a rattlesnake's rattle means freeze, do not run. Rosa keeps a decoy satchel for robbers, and the blue boiler valve vents steam safely while the red valve must never be opened under pressure.",
      scenarios: [
        {
          text: "At the platform, an elderly passenger struggles with a trunk while the whistle blows. Rosa watches from the step.",
          options: [
            { text: "Help lift the trunk aboard", grade: 3, result: "Rosa nods approval and presses her spare silver whistle into your hand. 'For coyotes,' she says.", effect: { type: "item", label: "Silver Whistle", duration: null } },
            { text: "Shove past to claim a good seat", grade: 1, result: "The trunk topples onto your foot. You limp aboard to general disapproval.", effect: { type: "wound", label: "Trunk-crushed foot", duration: 4 } },
            { text: "Offer advice from a safe distance", grade: 2, result: "The trunk gets aboard eventually, clipping your shin on the way.", effect: { type: "wound", label: "Clipped shin", duration: 2 } },
            { text: "Hide in the luggage car to avoid the fuss", grade: 0, result: "The luggage car is uncoupled before departure and left in the sun. The storm finds it first.", effect: null }
          ]
        },
        {
          text: "Two officials demand your tickets: one in a blue scarf, one in a red scarf with shiny new buttons. Rosa wears blue, as always.",
          options: [
            { text: "Hand your tickets to the red-scarfed official", grade: 1, result: "He pockets them and shoves you toward the door before Rosa intervenes. You land hard.", effect: { type: "wound", label: "Shoved and bruised", duration: 4 } },
            { text: "Give your tickets to the blue-scarfed conductor and report the impostor", grade: 3, result: "Rosa locks the impostor in the mail car and gives you her decoy satchel to guard. 'Robbers love it,' she winks.", effect: { type: "item", label: "Decoy Satchel", duration: null } },
            { text: "Refuse both and argue loudly", grade: 2, result: "Rosa sorts it out, but the impostor elbows you in the ribs escaping.", effect: { type: "wound", label: "Elbowed ribs", duration: 3 } },
            { text: "Jump off the moving train to avoid trouble", grade: 0, result: "The desert accepts your resignation permanently.", effect: null }
          ]
        },
        {
          text: "The dining car serves cactus fruit: a bowl of purple fruit and a bowl of green fruit, both looking delicious.",
          options: [
            { text: "Eat the purple fruit", grade: 3, result: "Sweet, ripe, and safe, exactly as Rosa's rule said. You feel restored.", effect: { type: "heal", label: "Refreshed", duration: 3 } },
            { text: "Eat the green fruit; green means healthy", grade: 1, result: "Green means poison here. You spend an hour folded over a bucket.", effect: { type: "curse", label: "Cactus poisoning", duration: 5 } },
            { text: "Mix both for balance", grade: 2, result: "Half a poisoning is still a poisoning, just a smaller one.", effect: { type: "wound", label: "Stomach cramps", duration: 3 } },
            { text: "Eat a whole bowl of green fruit to build tolerance", grade: 0, result: "Tolerance is not built that way. The dining car holds a small, sad service.", effect: null }
          ]
        },
        {
          text: "A rattling sound rises from under your seat. A rattlesnake is coiled around your boot, tail buzzing.",
          options: [
            { text: "Leap up and run down the aisle", grade: 1, result: "Movement triggers the strike. Fangs sink into your calf before Rosa hooks the snake away.", effect: { type: "wound", label: "Snakebite", duration: 6 } },
            { text: "Freeze completely and call softly for Rosa", grade: 3, result: "You hold still as stone. Rosa lifts the snake out with her hook and tips her hat.", effect: { type: "ally", label: "Conductor Rosa", duration: null } },
            { text: "Kick the snake away", grade: 2, result: "It flies, but not before a glancing bite grazes your ankle.", effect: { type: "wound", label: "Grazing bite", duration: 3 } },
            { text: "Grab it behind the head like in the stories", grade: 0, result: "The stories lied. The snake did not.", effect: null }
          ]
        },
        {
          text: "The engine is losing steam on a grade. The fireman has fainted, and a coal shovel leans by the firebox.",
          options: [
            { text: "Shovel coal steadily, in rhythm, and keep the shovel", grade: 3, result: "Pressure climbs, the train crests the grade, and the shovel stays in your hands.", effect: { type: "item", label: "Coal Shovel", duration: null } },
            { text: "Throw in the wooden seats for extra fuel", grade: 1, result: "The fire flares and scorches your arms; the train barely makes it.", effect: { type: "wound", label: "Scorched arms", duration: 5 } },
            { text: "Shovel as fast as humanly possible", grade: 2, result: "You keep steam up but wrench your back doing it.", effect: { type: "wound", label: "Wrenched back", duration: 3 } },
            { text: "Open the firebox and climb in to stoke from inside", grade: 0, result: "The firebox is not a workplace. It is a furnace.", effect: null }
          ]
        },
        {
          text: "A coupling has cracked on a slope. A sign reads: 'Chock the wheels before uncoupling.' Loose rocks litter the trackside.",
          options: [
            { text: "Uncouple first, then worry about rolling", grade: 1, result: "The car rolls, you chase it, and it wins. Rosa stops it with the brake and your dignity is crushed.", effect: { type: "wound", label: "Runaway-car bruising", duration: 5 } },
            { text: "Chock the wheels with rocks, then uncouple and repair", grade: 3, result: "By the book, and the book works. The coupling is swapped safely.", effect: null },
            { text: "Hold the car still with your own strength", grade: 2, result: "You hold it, heroically, until your shoulder pops.", effect: { type: "wound", label: "Popped shoulder", duration: 4 } },
            { text: "Let the rear car roll away with passengers aboard", grade: 0, result: "It rolls into the canyon. You were standing on the coupling when it went.", effect: null }
          ]
        },
        {
          text: "At the water stop, coyotes circle the passengers in the dusk, eyes glowing, closing in.",
          options: [
            { text: "Blow the Silver Whistle", grade: 3, requires: "Silver Whistle", result: "The piercing note scatters the pack into the dark, just as Rosa promised.", effect: null },
            { text: "Throw your dinner at them", grade: 2, result: "They eat, then follow you for dessert, nipping your heels back to the train.", effect: { type: "wound", label: "Nipped heels", duration: 3 } },
            { text: "Charge them waving a lantern", grade: 1, result: "They scatter, then regroup behind you. You return bitten and lanternless.", effect: { type: "wound", label: "Coyote bites", duration: 5 } },
            { text: "Lie down and play dead", grade: 0, result: "Coyotes are not fooled, and now you are conveniently at mouth height.", effect: null }
          ]
        },
        {
          text: "The water tower valve is rusted shut, and the engine's tank is nearly dry. The valve wheel has a slot that fits a flat lever.",
          options: [
            { text: "Turn the wheel with bare hands until it moves", grade: 2, result: "It moves, eventually, taking skin off both palms.", effect: { type: "wound", label: "Torn palms", duration: 3 } },
            { text: "Use the Coal Shovel as a lever in the slot", grade: 3, requires: "Coal Shovel", result: "Leverage wins. Water gushes into the tank and the engine sighs with relief.", effect: null },
            { text: "Shoot the valve open", grade: 1, result: "Water sprays everywhere, mostly into your face at pressure. Half the tank fills.", effect: { type: "wound", label: "Pressure-blasted face", duration: 4 } },
            { text: "Light a fire under the tower to melt the rust", grade: 0, result: "The wooden tower burns beautifully. The water, and you, come down together.", effect: null }
          ]
        },
        {
          text: "A dust devil spins toward the stopped train, full of grit and tumbleweed. The cars have shutters; a ditch runs alongside.",
          options: [
            { text: "Stand on the roof to watch it pass", grade: 0, result: "It does not pass. It collects you.", effect: null },
            { text: "Close the shutters and stay inside, low", grade: 3, result: "The devil rattles the train and moves on. You are dusty but whole.", effect: null },
            { text: "Run ahead of it down the track", grade: 1, result: "It is faster. You are sandblasted and thrown into the ditch.", effect: { type: "wound", label: "Sandblasted", duration: 5 } },
            { text: "Lie in the ditch and cover your head", grade: 2, result: "You survive with a mouthful of sand and a cactus spine in your elbow.", effect: { type: "wound", label: "Cactus spine", duration: 2 } }
          ]
        },
        {
          text: "The trestle bridge ahead has a weight-limit sign and one cracked plank. The train is heavy with luggage.",
          options: [
            { text: "Cross at full speed before it can break", grade: 0, result: "Speed adds force. The trestle files its objection by collapsing.", effect: null },
            { text: "Unload the heavy luggage, cross slowly, then ferry bags over", grade: 3, result: "Slow, careful, and across. Even the luggage survives.", effect: null },
            { text: "Cross slowly but keep everything aboard", grade: 2, result: "The plank cracks further and the car lurches, throwing you into a seat frame.", effect: { type: "wound", label: "Lurch bruising", duration: 3 } },
            { text: "Send the passengers across on foot first, in a crowd", grade: 1, result: "The plank gives under the crowd. Everyone scrambles back, you last and bleeding.", effect: { type: "wound", label: "Splintered leg", duration: 5 } }
          ]
        },
        {
          text: "The sandstorm's edge hits at a dry siding. The water barrel is empty. Tortoise tracks lead into the rocks; vultures circle a distant carcass.",
          options: [
            { text: "Follow the vultures; birds know water", grade: 1, result: "Vultures know carrion, as Rosa said. You find a dead mule and lose an hour.", effect: { type: "curse", label: "Dehydrated", duration: 4 } },
            { text: "Follow the tortoise tracks toward underground water", grade: 3, result: "The tracks end at a shaded seep. You fill every canteen.", effect: { type: "heal", label: "Watered and rested", duration: 3 } },
            { text: "Dig where you stand", grade: 2, result: "You find damp sand and blisters, but no water.", effect: { type: "wound", label: "Digging blisters", duration: 2 } },
            { text: "Walk into the storm to find the next town", grade: 0, result: "The storm is a wall of sand. It keeps you.", effect: null }
          ]
        },
        {
          text: "A robber boards at the siding, demanding the passengers' valuables. Rosa's decoy satchel is heavy with painted rocks and fake notes.",
          options: [
            { text: "Hand over the Decoy Satchel with a show of reluctance", grade: 3, requires: "Decoy Satchel", result: "He grabs it and flees, delighted. Rosa's painted rocks have saved the day again.", effect: null },
            { text: "Hand over your real valuables", grade: 2, result: "He takes them and shoves you down leaving. You are poorer and bruised.", effect: { type: "wound", label: "Robbed and shoved", duration: 3 } },
            { text: "Refuse and tackle him", grade: 1, result: "He is bigger than he looked. You win, eventually, with a broken nose.", effect: { type: "wound", label: "Broken nose", duration: 5 } },
            { text: "Pull the red emergency cord while on the cliff edge", grade: 0, result: "The brakes lock on the cliff curve, exactly what Rosa warned against. The train goes over.", effect: null }
          ]
        },
        {
          text: "The boiler pressure gauge climbs into the red. Two valves gleam: a blue one and a red one, hissing faintly.",
          options: [
            { text: "Open the red valve; red means danger, so vent it", grade: 0, result: "Rosa's rule was the opposite. The boiler answers with an explosion.", effect: null },
            { text: "Open the blue valve to vent steam safely", grade: 3, result: "Steam roars out the safe vent and the needle falls. The engine lives.", effect: null },
            { text: "Throw cold water on the boiler", grade: 1, result: "Thermal shock cracks a seam and scalds you with escaping steam.", effect: { type: "wound", label: "Steam scald", duration: 5 } },
            { text: "Shovel faster to use up the pressure", grade: 2, result: "Pressure climbs higher before it falls; a pipe bursts near your leg.", effect: { type: "wound", label: "Burst-pipe burn", duration: 3 } }
          ]
        },
        {
          text: "The train enters a long tunnel. Thousands of bats hang from the roof, stirring at the lantern light and noise.",
          options: [
            { text: "Dim the lanterns and keep everyone quiet", grade: 3, result: "The bats settle. The train glides through in near darkness, untouched.", effect: null },
            { text: "Bang a pan to clear them out ahead", grade: 1, result: "They clear out through the train. You are bitten, scratched, and covered in guano.", effect: { type: "curse", label: "Bat-scratched", duration: 4 } },
            { text: "Keep lanterns bright so you can see them coming", grade: 2, result: "You see them coming, all right, straight at the light and your face.", effect: { type: "wound", label: "Bat collisions", duration: 3 } },
            { text: "Climb onto the roof to shoo them", grade: 0, result: "Tunnel roofs are lower than they look. Much lower.", effect: null }
          ]
        },
        {
          text: "FINAL: Cinder Canyon station lights glow ahead as the sandstorm wall closes behind you. The blue cord calls Rosa; the red cord is the emergency brake.",
          options: [
            { text: "Pull the blue cord to signal Rosa, who brakes smoothly into the station", grade: 3, result: "The train sighs to a stop as the storm hits the station roof. Every survivor steps onto the platform: the adventure ends with Rosa's grin and hot soup.", effect: null },
            { text: "Pull the red cord at full speed", grade: 0, result: "The locked wheels derail the train short of the platform, in the teeth of the storm.", effect: null },
            { text: "Jump off before the station to beat the storm", grade: 2, result: "You land in a gravel pile, sprain everything, and limp in as the doors close.", effect: { type: "wound", label: "Gravel landing", duration: 4 } },
            { text: "Stay aboard and ride past the station", grade: 1, result: "The storm catches the train on the open line. You survive the night battered in a siding, and walk in at dawn.", effect: { type: "wound", label: "Storm-battered", duration: 5 } }
          ]
        }
      ]
    },
    {
      title: "The Moonmoth Bakery Delivery",
      intro: "Grandma's bakery must deliver a moonberry cake to the Moon Queen before dawn, unopened and cool, or the Night Market loses its moonlight. Grandma's notes say: moonmoths follow lavender scent and fear smoke; talking mushrooms tell the truth when complimented and lie when insulted; river sprites accept shiny buttons and hate iron coins; bramble thorns sleep if you hum low; foxes trade fairly if you count aloud; and the cake box must never be opened in sunlight. A sprig of lavender and a cool cloth sit by the cake.",
      scenarios: [
        {
          text: "The cake is boxed. Grandma's lavender sprig and cool cloth sit beside it, and the night road waits.",
          options: [
            { text: "Pack the cake with the cool cloth and take the lavender sprig", grade: 3, result: "Cool, fragrant, and ready. Grandma would nod once, which is high praise.", effect: { type: "item", label: "Lavender Sprig", duration: null } },
            { text: "Carry the box bare-handed to save time", grade: 2, result: "Your warm hands soften the icing. It will hold, probably, and your arms ache.", effect: { type: "wound", label: "Aching arms", duration: 2 } },
            { text: "Open the box to check the cake looks perfect", grade: 1, result: "Night air and your breath wilt the moonberry glaze. It is diminished, and so is your confidence.", effect: { type: "curse", label: "Wilted glaze", duration: 4 } },
            { text: "Balance the box on your head and skip", grade: 0, result: "The cake survives. You, slipping on a moonlit stone into the millpond, do not.", effect: null }
          ]
        },
        {
          text: "The path forks. Two talking mushrooms guard the signs, looking vain and expectant.",
          options: [
            { text: "Insult the mushrooms until they tell you the way", grade: 1, result: "Insulted mushrooms lie, as Grandma warned. You take the swamp path and sink to your knees.", effect: { type: "wound", label: "Swamp-sunk legs", duration: 4 } },
            { text: "Compliment their splendid caps and ask the way", grade: 3, result: "Flattered mushrooms tell the truth: the left path. One gifts you a shiny button for your manners.", effect: { type: "item", label: "Shiny Button", duration: null } },
            { text: "Guess a path without asking", grade: 2, result: "You guess wrong, backtrack through nettles, and lose an hour.", effect: { type: "wound", label: "Nettle stings", duration: 3 } },
            { text: "Eat one mushroom to show dominance", grade: 0, result: "Talking mushrooms are poisonous and vindictive. The other one laughs as you fall.", effect: null }
          ]
        },
        {
          text: "A wall of bramble thorns blocks the path, twitching like it is listening. Grandma's note about humming comes to mind.",
          options: [
            { text: "Hack through with a stick", grade: 1, result: "The brambles fight back. You emerge shredded and itching.", effect: { type: "curse", label: "Bramble itch", duration: 5 } },
            { text: "Hum low and steady as you walk through", grade: 3, result: "The thorns droop asleep and part like curtains. Not a scratch.", effect: null },
            { text: "Squeeze through the biggest gap", grade: 2, result: "You make it, leaving skin and a sleeve behind.", effect: { type: "wound", label: "Thorn scratches", duration: 3 } },
            { text: "Burn the brambles clear", grade: 0, result: "Dry bramble, night wind, and a cake box make a terrible combination. The fire takes everything.", effect: null }
          ]
        },
        {
          text: "A river sprite rises from the ford, holding out a webbed hand for the toll. Your purse holds iron coins.",
          options: [
            { text: "Offer the Shiny Button", grade: 3, requires: "Shiny Button", result: "The sprite squeals with delight and parts the water into a dry path.", effect: null },
            { text: "Offer an iron coin", grade: 1, result: "Sprites hate iron. The river rises and slaps you onto the far bank, half-drowned.", effect: { type: "wound", label: "Half-drowned", duration: 5 } },
            { text: "Wade across holding the cake high", grade: 2, result: "You cross, soaked and shivering, cake miraculously dry.", effect: { type: "wound", label: "Soaked and shivering", duration: 3 } },
            { text: "Try to swim under the sprite", grade: 0, result: "The sprite holds you under to think about your manners. Permanently.", effect: null }
          ]
        },
        {
          text: "A fox named Pip offers a shortcut map and a pair of thick oven mitts, in trade for three moonberries from your pouch.",
          options: [
            { text: "Count the moonberries aloud, one by one, as you trade", grade: 3, result: "Foxes trade fairly when you count aloud. Pip honours the deal and adds the mitts with a bow.", effect: { type: "item", label: "Thick Oven Mitts", duration: null } },
            { text: "Hand over the pouch without counting", grade: 2, result: "Pip takes five berries and the map is drawn in disappearing ink. The mitts, at least, are real but singed.", effect: { type: "wound", label: "Fox-bitten fingers", duration: 2 } },
            { text: "Try to cheat Pip with painted pebbles", grade: 1, result: "Pip spots it instantly and bites your hand, then sells you the map at double price.", effect: { type: "wound", label: "Fox bite", duration: 4 } },
            { text: "Grab the map and run", grade: 0, result: "Pip's whole family was waiting in the hedge. Foxes are faster than you.", effect: null }
          ]
        },
        {
          text: "Rain begins to fall, warm and steady. The cake box is cardboard; a giant leaf, a hollow log, and open sky are your options.",
          options: [
            { text: "Shelter the box under the giant leaf and keep walking", grade: 3, result: "The leaf sheds the rain like a roof. Cake and courier stay dry.", effect: null },
            { text: "Hide in the hollow log until it stops", grade: 2, result: "The log is occupied by hedgehogs. You wait, prickled, losing precious time.", effect: { type: "wound", label: "Hedgehog prickles", duration: 2 } },
            { text: "Run through the rain; cardboard is sturdy", grade: 1, result: "The box sags and nearly collapses. You carry it like a newborn, arms burning.", effect: { type: "wound", label: "Strained arms", duration: 4 } },
            { text: "Open the box to let the rain cool the cake", grade: 0, result: "Moonberry cake and rain make a puddle. The Moon Queen's displeasure is legendary and fatal.", effect: null }
          ]
        },
        {
          text: "A swarm of moonmoths, each the size of a dinner plate, circles your lantern, bumping it toward the cake box.",
          options: [
            { text: "Wave the Lavender Sprig so they follow its scent away", grade: 3, requires: "Lavender Sprig", result: "The moths drift after the lavender like a silver river, and one stays to light your way.", effect: { type: "ally", label: "Moonmoth Guide", duration: 4 } },
            { text: "Light a smoky torch to drive them off", grade: 2, result: "Moonmoths fear smoke and flee, but the smoke stings your eyes and throat.", effect: { type: "wound", label: "Smoke-stung eyes", duration: 3 } },
            { text: "Swat them away from the lantern", grade: 1, result: "Dinner-plate moths swat back. You are battered and dusted with itching scales.", effect: { type: "curse", label: "Moth-scale itch", duration: 4 } },
            { text: "Open the cake box to distract them with moonberries", grade: 0, result: "They take the cake, the box, and, in the frenzy, you.", effect: null }
          ]
        },
        {
          text: "A troll guards the stone bridge. 'Answer true,' he rumbles. 'What follows the lavender, fears the smoke, and lights the Night Market road?'",
          options: [
            { text: "Answer: the moonmoth", grade: 3, result: "The troll beams. 'Grandma's grandchild, surely.' He steps aside and offers you a restorative plum.", effect: { type: "heal", label: "Troll's plum", duration: 3 } },
            { text: "Answer: a dragon", grade: 1, result: "Wrong. The troll flicks you into the shallows to think it over, then lets you pass, bruised.", effect: { type: "wound", label: "Troll-flicked", duration: 4 } },
            { text: "Offer him a moonberry instead of answering", grade: 2, result: "He accepts, but squeezes you in a grateful hug that cracks something.", effect: { type: "wound", label: "Troll hug", duration: 3 } },
            { text: "Tell him riddles are stupid and push past", grade: 0, result: "The troll agrees riddles are stupid. Bridges, however, are for tolls. He collects yours.", effect: null }
          ]
        },
        {
          text: "Pixie dust drifts across the path in a glittering cloud. Grandma's margin note: 'Dust makes you sneeze your memories out. Wet cloth helps.'",
          options: [
            { text: "Press a damp cloth over your nose and walk through", grade: 3, result: "Not one sneeze. Your memories, and the cake, remain intact.", effect: null },
            { text: "Hold your breath and sprint", grade: 2, result: "You almost make it, then sneeze once and forget why your knee hurts.", effect: { type: "wound", label: "Memory sneeze", duration: 2 } },
            { text: "Walk through breathing normally; pixies are friendly", grade: 1, result: "You sneeze out an hour and wake in a ditch, cake beside you, dignity gone.", effect: { type: "curse", label: "Sneezed-out hour", duration: 4 } },
            { text: "Inhale deeply to see what happens", grade: 0, result: "You sneeze out everything, including how to breathe. The pixies hold a tiny funeral.", effect: null }
          ]
        },
        {
          text: "The Night Market's iron gate is heated by forge-fires on the other side, glowing faintly. The handle is bare metal.",
          options: [
            { text: "Grip the handle with the Thick Oven Mitts", grade: 3, requires: "Thick Oven Mitts", result: "The mitts shrug off the heat. The gate swings open into lamplight and music.", effect: null },
            { text: "Grip it bare-handed, quickly", grade: 1, result: "Quick is not quick enough. Your palm blisters badly before the gate moves.", effect: { type: "wound", label: "Blistered palm", duration: 5 } },
            { text: "Wrap your sleeve around your hand", grade: 2, result: "The sleeve smoulders and your hand still burns, but the gate opens.", effect: { type: "wound", label: "Singed hand", duration: 3 } },
            { text: "Climb the glowing gate", grade: 0, result: "Iron, heat, and height: a combination the market mourns briefly.", effect: null }
          ]
        },
        {
          text: "Inside the market, a sleeping giant blocks the lane, snoring gusts that could blow the cake box open. Moss grows thick beside him.",
          options: [
            { text: "Tiptoe across the moss, timing his snores", grade: 3, result: "Soft moss, soft steps. You pass like a rumour.", effect: null },
            { text: "Walk past normally; giants sleep deeply", grade: 1, result: "A snore-gust slams you into a stall. You and the cake survive, barely.", effect: { type: "wound", label: "Snore-slammed", duration: 4 } },
            { text: "Tickle his nose with the lavender to move him", grade: 2, result: "He sneezes, rolls over, and nearly rolls onto you.", effect: { type: "wound", label: "Nearly giant-squashed", duration: 3 } },
            { text: "Shout for him to move", grade: 0, result: "He moves. One sleepy hand comes down where you were standing, and standing ends.", effect: null }
          ]
        },
        {
          text: "The cake box feels warm. A stream runs cold beside the lane, with smooth stones in the shallows. A forge offers to 'fix' the cake with heat.",
          options: [
            { text: "Rest the box on the cool stream stones for a minute", grade: 3, result: "The cold stone draws the warmth out. The cake is cool and perfect again.", effect: { type: "heal", label: "Cooled and calm", duration: 2 } },
            { text: "Dip the whole box in the stream", grade: 1, result: "Cardboard and water, again. You rescue it, soaked, and your hands go numb.", effect: { type: "wound", label: "Numb hands", duration: 4 } },
            { text: "Fan the box with your hat as you walk", grade: 2, result: "It helps a little. Your arm cramps and the cake stays merely warm.", effect: { type: "wound", label: "Cramped arm", duration: 2 } },
            { text: "Let the forge re-bake the cake firmer", grade: 0, result: "Moonberry cake in a forge becomes a firework. You are the fuse.", effect: null }
          ]
        },
        {
          text: "A rival baker, Crumb, offers a shortcut through his sunlit glasshouse. Dawn is near; the shaded lane is longer but covered.",
          options: [
            { text: "Take the shaded lane, however long", grade: 3, result: "Grandma's rule holds: never sunlight. You arrive with the cake cool and unopened.", effect: null },
            { text: "Take the glasshouse shortcut, running", grade: 1, result: "Sunlight through glass wilts the glaze and Crumb trips you for good measure.", effect: { type: "curse", label: "Sun-wilted cake", duration: 4 } },
            { text: "Take the glasshouse but cover the box with your coat", grade: 2, result: "The coat helps; the heat still seeps in and you stagger out dizzy.", effect: { type: "wound", label: "Heat-dizzy", duration: 3 } },
            { text: "Open the box in the glasshouse to prove it is fine", grade: 0, result: "Sunlight on an opened moonberry cake is an explosion of light. Crumb survives. You do not.", effect: null }
          ]
        },
        {
          text: "The Moon Queen's pavilion stands ahead, but her guard moths demand proof you are Grandma's courier. Grandma always signed her boxes with a lavender sprig pressed in wax.",
          options: [
            { text: "Show the lavender-wax seal on the unopened box", grade: 3, result: "The guard moths bow in a silver wave and usher you in.", effect: null },
            { text: "Argue that you look trustworthy", grade: 2, result: "They debate it, bump you around, and finally let you pass, ruffled.", effect: { type: "wound", label: "Moth-buffeted", duration: 2 } },
            { text: "Try to sneak past the guard moths", grade: 1, result: "Moths see in the dark. You are caught, dusted, and delivered upside down.", effect: { type: "curse", label: "Moth-dusted", duration: 3 } },
            { text: "Open the box to show them the cake", grade: 0, result: "The first light of dawn touches the opened cake. The pavilion, the moths, and you learn why Grandma made rules.", effect: null }
          ]
        },
        {
          text: "FINAL: The Moon Queen waits as dawn pales the sky. The cake must be presented unopened, cool, and before the first sunbeam touches the pavilion.",
          options: [
            { text: "Present the unopened, cool cake with both hands and a bow", grade: 3, result: "The Queen opens it herself and moonlight spills out, renewing the Night Market for a year. Every survivor is feasted as heroes: the adventure ends in silver light and second helpings.", effect: null },
            { text: "Open it yourself with a flourish", grade: 0, result: "Dawn light plus opened cake ends the ceremony, the market's moonlight, and you.", effect: null },
            { text: "Present it, but drop to one knee and nearly drop the box", grade: 2, result: "You catch it at the last inch, wrenching your back. The Queen pretends not to notice.", effect: { type: "wound", label: "Wrenched back", duration: 3 } },
            { text: "Demand payment before handing it over", grade: 1, result: "The Queen pays, in cursed moon-coins that itch forever, and the feast is pointedly smaller.", effect: { type: "curse", label: "Itching moon-coins", duration: null } }
          ]
        }
      ]
    }
  ]
};
