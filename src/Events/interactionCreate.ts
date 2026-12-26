import { Events, MessageFlags } from "discord.js";
import { Command, Strings, Utils } from "..";
import { ArgumentType, FlagArgument, NumericArgument, ParsedArguments } from "../Classes/Arguments";
import EventHandler from "../Classes/EventHandler";
import InteractionContext from "../Classes/InteractionContext";
import { ComponentInteractionBasedContext, ModalSubmitBasedContext } from "../Interfaces/Context";

export default new EventHandler(Events.InteractionCreate, (bot) => async (int): Promise<void> => {
    if (int.isButton()) {
        const component = Command.parseComponentId(int.customId);
        if (component === null) {
            int.reply({ content: "unknown component??", flags: MessageFlags.Ephemeral });
            bot.logger.warn(`Could not parse button component id: ${int.customId}`);
            return;
        }

        const command = bot.commandById(component.commandId);
        if (!command) {
            int.reply({ content: "unknown command??", flags: MessageFlags.Ephemeral });
            bot.logger.warn(`Could not find command for component id: ${int.customId}, ${component.commandId}`);
            return;
        }

        if (!command.runComponent) {
            bot.logger.warn(`Command ${command.getFullId()} does not have a runComponent handler, but received a component interaction`);
            return;
        }

        let errored = false;
        await command.runComponent(bot, <ComponentInteractionBasedContext>new InteractionContext(int), component.subId, component.data)?.catch?.((err) => {
            bot.logger.error(Strings.get("bread_framework.utils.discord.error_log", command.getName(), err?.toString?.() || Strings.get("bread_framework.utils.discord.error_log.empty")));
            // eslint-disable-next-line no-console
            console.error(err);
            errored = true;
        });
        if (errored)
            if (!int.deferred)
                int.reply({ content: Strings.get("bread_framework.events.interaction.component_error"), flags: MessageFlags.Ephemeral });

        return;
    }
    else if (int.isChatInputCommand()) {
        // int.reply("how do commands work");
        // TODO: just this entirely, but also commandByName
        // although this should probably search on something slightly different

        let command: Command | null = null;
        if (bot.storedCommands.length > 0) {
            const stored = bot.storedCommands.find((c) => c.raw.id === int.commandId);
            if (stored) command = bot.commandById(stored.id);
        }
        // legacy fallback
        if (!command) {
            const cmd = int.commandName.toLowerCase();
            command = bot.commandByName(cmd);
        }

        if (!command) return void int.reply({ content: "unknown command??", flags: MessageFlags.Ephemeral });

        const args = new ParsedArguments();

        for (const arg of command.args) {
            let argName = Command.getDiscordArgumentName(arg);

            if (bot.storedCommands.length > 0) {
                const stored = bot.storedCommands.find((c) => c.raw.id === int.commandId);
                if (stored) argName = stored.args[arg.id];
            }

            if (arg.required && !int.options.get(argName)) return void int.reply({ content: "missing a required argument??", flags: MessageFlags.Ephemeral });
            switch (arg.type) {
                case ArgumentType.String:
                case ArgumentType.GreedyString:
                    args.add(arg, int.options.getString(argName));
                    break;
                // TODO: change mention to actually use the mention option type
                case ArgumentType.User:
                case ArgumentType.Mention:
                    args.add(arg, int.options.getUser(argName));
                    break;
                case ArgumentType.Flag:
                    args.add(arg, int.options.getBoolean(argName) ?? (<FlagArgument>arg).getDefaultValue());
                    break;
                case ArgumentType.Integer:
                    args.add(arg, int.options.getInteger(argName) ?? (<NumericArgument<ArgumentType.Integer>>arg).getDefaultValue());
                    break;
                case ArgumentType.Number:
                    args.add(arg, int.options.getNumber(argName) ?? (<NumericArgument<ArgumentType.Number>>arg).getDefaultValue());
                    break;
                case ArgumentType.Channel:
                    args.add(arg, int.options.getChannel(argName) ?? undefined);
                    break;
                case ArgumentType.Role:
                    args.add(arg, int.options.getRole(argName) ?? undefined);
                    break;
                default:
                    bot.logger.warn(`Unknown argument type ${arg.type} for ${Command.getArgumentName(arg)} in ${command.getName()}`);
                    break;
            }
        }

        if (command) Utils.discord.runCommand(bot, new InteractionContext(int), args, command);
        else int.reply("unknown command error");
    }
    else if (int.isModalSubmit()) {
        const component = Command.parseComponentId(int.customId);
        if (component === null) {
            int.reply({ content: "unknown modal??", flags: MessageFlags.Ephemeral });
            bot.logger.warn(`Could not parse modal component id: ${int.customId}`);
            return;
        }

        const command = bot.commandById(component.commandId);
        if (!command) {
            int.reply({ content: "unknown command??", flags: MessageFlags.Ephemeral });
            bot.logger.warn(`Could not find command for modal id: ${int.customId}, ${component.commandId}`);
            return;
        }

        if (!command.runModal) {
            bot.logger.warn(`Command ${command.getFullId()} does not have a runModal handler, but received a modal interaction`);
            return;
        }

        await command.runModal(bot, <ModalSubmitBasedContext>new InteractionContext(int), component.subId, component.data);
    }
});
