/** @jsxRuntime classic */
/** @jsx React.createElement */
import * as React from 'react';
import type { ComponentProps, ComponentType } from 'react';
/** Keep the agent pages' focus, sizing and disabled styles together. */
export declare const buttonBase = "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-all disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 shrink-0 [&_svg]:shrink-0 outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]";
export declare const buttonStyles: {
    readonly variants: {
        readonly variant: {
            readonly default: "bg-primary text-primary-foreground hover:bg-primary/90";
            readonly destructive: "bg-destructive text-destructive-foreground hover:bg-destructive/90";
            readonly outline: "border bg-transparent hover:bg-accent hover:text-accent-foreground";
            readonly secondary: "bg-secondary text-secondary-foreground hover:bg-secondary/80";
            readonly ghost: "hover:bg-accent hover:text-accent-foreground";
            readonly link: "text-primary underline-offset-4 hover:underline";
        };
        readonly size: {
            readonly default: "h-9 px-4 py-2 has-[>svg]:px-3";
            readonly sm: "h-8 rounded-md gap-1.5 px-3 has-[>svg]:px-2.5";
            readonly lg: "h-10 rounded-md px-6 has-[>svg]:px-4";
            readonly icon: "size-9";
        };
    };
    readonly defaultVariants: {
        readonly variant: "default";
        readonly size: "default";
    };
};
type Variants = typeof buttonStyles.variants;
type Choices = {
    [K in keyof Variants]?: keyof Variants[K] | null;
};
type Props = ComponentProps<'button'> & Choices & {
    asChild?: boolean;
};
/** Use the module's Radix slot and class resolver, forwarding native props and the ref unchanged. */
export declare function sessionButton(Slot: ComponentType<ComponentProps<'button'>>, classes: (props: Choices & {
    className: string | undefined;
}) => string): ({ className, variant, size, asChild, ...props }: Props) => React.JSX.Element;
export {};
