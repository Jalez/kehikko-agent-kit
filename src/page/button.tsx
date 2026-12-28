/** @jsxRuntime classic */
/** @jsx React.createElement */
import * as React from 'react'
import type { ComponentProps, ComponentType } from 'react'

/** Keep the agent pages' focus, sizing and disabled styles together. */
export const buttonBase = "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-all disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 shrink-0 [&_svg]:shrink-0 outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]"
export const buttonStyles = {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground hover:bg-primary/90',
        destructive: 'bg-destructive text-destructive-foreground hover:bg-destructive/90',
        outline: 'border bg-transparent hover:bg-accent hover:text-accent-foreground',
        secondary: 'bg-secondary text-secondary-foreground hover:bg-secondary/80',
        ghost: 'hover:bg-accent hover:text-accent-foreground',
        link: 'text-primary underline-offset-4 hover:underline',
      },
      size: {
        default: 'h-9 px-4 py-2 has-[>svg]:px-3',
        sm: 'h-8 rounded-md gap-1.5 px-3 has-[>svg]:px-2.5',
        lg: 'h-10 rounded-md px-6 has-[>svg]:px-4',
        icon: 'size-9',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  } as const

type Variants = typeof buttonStyles.variants
type Choices = { [K in keyof Variants]?: keyof Variants[K] | null }
type Props = ComponentProps<'button'> & Choices & { asChild?: boolean }

/** Use the module's Radix slot and class resolver, forwarding native props and the ref unchanged. */
export function sessionButton(
  Slot: ComponentType<ComponentProps<'button'>>,
  classes: (props: Choices & { className: string | undefined }) => string,
) {
  return function Button({ className, variant, size, asChild = false, ...props }: Props) {
    const Comp = asChild ? Slot : 'button'
    return <Comp data-slot="button" className={classes({ variant, size, className })} {...props} />
  }
}
