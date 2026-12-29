import { createHash } from 'node:crypto'

import { Injectable, Logger } from '@nestjs/common'

import { PrismaService } from '@plusone/elgato-persistence'

import { DeviceService } from '../device/device.service'
import { TransitionToColorRequestDto } from '../device/dto/transition-to-color-request.dto'

import { ActionRequestDto } from './dto/action-request.dto'
import { CommandRequestDto } from './dto/command-request.dto'
import { CommandResponseDto } from './dto/command-response.dto'
import { CommandsListResponseDto } from './dto/commands-list-response.dto'

@Injectable()
export class CommandsService {
  private logger = new Logger(CommandsService.name)

  constructor(
    private readonly deviceService: DeviceService,
    private readonly prismaService: PrismaService,
  ) {}

  async createCommand(request: CommandRequestDto): Promise<CommandResponseDto> {
    return this.prismaService.db.transaction(async (tx) => {
      const command = await tx.orm.Command.create({
        name: request.name,
        hash: createHash('md5').update(request.name).digest('hex'),
      })
      if (request.actions.length > 0) {
        await tx.orm.CommandAction.createAll(
          request.actions.map((action) => ({ ...this.actionToInput(action), commandId: command.id })),
        )
      }
      return tx.orm.Command.where({ id: command.id }).include('actions').firstOrThrow()
    })
  }

  async getCommands(): Promise<CommandsListResponseDto> {
    return {
      commands: await this.prismaService.orm.Command.include('actions').all(),
    }
  }

  async getCommand(commandId: number): Promise<CommandResponseDto> {
    return this.prismaService.orm.Command.where({ id: commandId }).include('actions').firstOrThrow()
  }

  async updateCommand(commandId: number, commandRequest: CommandRequestDto): Promise<CommandResponseDto> {
    return this.prismaService.db.transaction(async (tx) => {
      const command = await tx.orm.Command.where({ id: commandId }).updateFirst({
        name: commandRequest.name,
        hash: createHash('md5').update(commandRequest.name).digest('hex'),
      })
      if (!command) {
        throw new Error(`Command ${commandId} was not found`)
      }

      await tx.orm.CommandAction.where({ commandId }).deleteAll()
      if (commandRequest.actions.length > 0) {
        await tx.orm.CommandAction.createAll(
          commandRequest.actions.map((action) => ({ ...this.actionToInput(action), commandId })),
        )
      }
      return tx.orm.Command.where({ id: commandId }).include('actions').firstOrThrow()
    })
  }

  async deleteCommand(commandId: number) {
    await this.prismaService.orm.Command.where({ id: commandId }).deleteFirst()
  }

  async executeCommand(hash: string) {
    const command = await this.prismaService.orm.Command.where({ hash })
      .include('actions', (actions) =>
        actions.select('macAddress', 'on', 'powerOnly', 'hue', 'brightness', 'saturation'),
      )
      .firstOrThrow()

    this.logger.log(`Command ${command.name} has been triggered.`)

    for (const { macAddress, on, powerOnly, ...state } of command.actions) {
      // TODO: determine if a certain color/temperature should be set or just on/off
      if (on) {
        if (powerOnly || state.hue === null || state.brightness === null || state.saturation === null) {
          await this.deviceService.setPowerState(macAddress, { on })
        } else {
          await this.deviceService.transitionToColor(macAddress, state as TransitionToColorRequestDto)
        }
      } else {
        await this.deviceService.setPowerState(macAddress, { on })
      }
    }
  }

  private actionToInput(action: ActionRequestDto) {
    return {
      on: action.on,
      powerOnly: action.powerOnly,
      macAddress: action.macAddress,
      hue: action.powerOnly ? null : action.hue,
      brightness: action.powerOnly ? null : action.brightness,
      saturation: action.powerOnly ? null : action.saturation,
    }
  }
}
