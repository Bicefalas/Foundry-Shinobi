// Chat button handler
/**
 * Execute  chat button click event and return the result.
 */
export async function chatButton(chatMessage, buttonType) {
    const actorId = chatMessage.speaker.actor;
    const actor = game.actors.get(actorId);

    if (buttonType == "chatButtonFumble") {
        const table = await fromUuid("Compendium.shinobi.rolltables.RollTable.YJa6KsWMNTC859HM");
        await table.draw({ displayChat: true });
    }

    if (buttonType == "chatButtonDefense") {
        const activeTokens = canvas.tokens.controlled;
        if (activeTokens.length < 1) {
            ui.notifications.warn(game.i18n.localize("No token selected."));
            return;
        } else if (activeTokens.length > 1) {
            ui.notifications.warn(game.i18n.localize("Multiple tokens selected."));
            return;
        }
        const targetActors = [];
        activeTokens.forEach((token) => {
            targetActors.push(token.actor);
        });
        const targetActor = targetActors[0];

        // The Omnyoji defends with Magic Capacity instead of Defense Capacity.
        const usesMagic = targetActor.system.class?.value === "omnyoji";
        const capacity = usesMagic
            ? targetActor.system.combat.magic
            : targetActor.system.combat.defense;

        const capacityLabel = usesMagic
            ? "Magic Capacity"
            : "Defense Capacity";



        // Add armor for a Defense roll (DialogV2: the legacy global Dialog is deprecated)
        const renderTemplate = foundry.applications.handlebars.renderTemplate;
        const DialogV2 = foundry.applications.api.DialogV2;
        const armorInput = await DialogV2.wait({
            window: { title: game.i18n.localize("Indicate your Armor Value") },
            content: await renderTemplate("systems/shinobi/templates/roll/parts/armor-dialog.hbs", {
                capacity: capacity,
                capacityLabel: game.i18n.localize(capacityLabel)
            }),
            buttons: [
                {
                    action: "ok",
                    icon: "fas fa-check",
                    label: game.i18n.localize("OK"),
                    default: true,
                    callback: (event, button) => button.form.elements.armor?.value ?? "0"
                },
                {
                    action: "cancel",
                    icon: "fas fa-times",
                    label: game.i18n.localize("Cancel"),
                    callback: () => false
                }
            ],
            rejectClose: false
        });


        // null => cancelled or closed
        const confirmed = armorInput !== false && armorInput !== null;

        if (!confirmed) return;

        const armor = Number(armorInput) || 0;

        // Construct the Defense Roll instance

        //TODO Work on the damage calculation when the add is lower than 0 (Counter attacks)

        let totalDefenseRoll = new Roll(
            "1d10x10 + @capacity + @armor",
            {
                capacity: capacity,
                armor: armor
            }
        );

        // Execute the roll
        await totalDefenseRoll.evaluate();

        let chatData = {
            speaker: ChatMessage.getSpeaker({ actor: targetActor }),
            flavor: game.i18n.localize("Check of") + " " + game.i18n.localize(capacityLabel),
        };

        let template = "systems/shinobi/templates/roll/roll.hbs";

        let chatCritical = null;
        let chatFumble = null;
        if (totalDefenseRoll.terms[0].total >= 10) chatCritical = 1;
        if (totalDefenseRoll.terms[0].total == 1) chatFumble = 1;


        chatData.content = await renderTemplate(
            template,
            {
                formula: totalDefenseRoll.formula,
                tooltip: await totalDefenseRoll.getTooltip(),
                critical: chatCritical,
                fumble: chatFumble,
                total: totalDefenseRoll.total,
                rolls: [totalDefenseRoll],
            }
        );

        await totalDefenseRoll.toMessage(chatData)

        let totalDefense = totalDefenseRoll.total;


        let differenceValue = 0;

        let totalAttack = chatMessage.rolls[0]?.total ?? 0;


        differenceValue = totalAttack - totalDefense;

        let combatResult = 0;
        let isCounterAttack = false;
        let counterAttackBonus = 0;

        // Counterattack: defense exceeds attack by 4 or more points.
        if (differenceValue <= -4) {
            isCounterAttack = true;
            counterAttackBonus = Math.floor(Math.abs(differenceValue) / 2);
        }
        // Normal damage calculation
        else {
            switch (true) {
                case differenceValue < 4:
                    combatResult = 0;
                    break;
                case differenceValue < 6:
                    combatResult = 25;
                    break;
                case differenceValue < 9:
                    combatResult = 50;
                    break;
                case differenceValue < 11:
                    combatResult = 75;
                    break;
                case differenceValue < 14:
                    combatResult = 100;
                    break;
                case differenceValue < 19:
                    combatResult = 150;
                    break;
                case differenceValue < 24:
                    combatResult = 200;
                    break;
                case differenceValue < 30:
                    combatResult = 300;
                    break;
                case differenceValue < 37:
                    combatResult = 400;
                    break;
                default:
                    combatResult = 600;
                    break;
            }
        }

        const speaker = ChatMessage.getSpeaker({ actor: actor });

        let chatData2 = {
            speaker: speaker,
            flavor: game.i18n.localize(
                isCounterAttack ? "Counterattack" : "Damage Calculation"
            ),
        };

        chatData2.content = await renderTemplate(
            "systems/shinobi/templates/roll/roll-apply.hbs",
            {
                differenceValue: differenceValue,
                value: combatResult,
                target: targetActor.name,
                type: buttonType,
                isCounterAttack: isCounterAttack,
                counterAttackBonus: counterAttackBonus,
            }
        );

        await ChatMessage.create(chatData2);
    }
}