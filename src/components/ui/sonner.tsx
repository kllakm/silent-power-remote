import { Toaster as Sonner } from "sonner";

type ToasterProps = React.ComponentProps<typeof Sonner>;

const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      className="toaster group"
      toastOptions={{
        classNames: {
          toast:
            "group toast group-[.toaster]:!bg-[#2f3033] group-[.toaster]:!text-[#f1f1f1] group-[.toaster]:!border-0 group-[.toaster]:!rounded-lg group-[.toaster]:!shadow-[0_3px_12px_rgba(0,0,0,0.45)] group-[.toaster]:!px-4 group-[.toaster]:!py-3.5 group-[.toaster]:text-[14px]",
          description: "group-[.toast]:text-muted-foreground",
          actionButton: "group-[.toast]:bg-primary group-[.toast]:text-primary-foreground",
          cancelButton: "group-[.toast]:bg-muted group-[.toast]:text-muted-foreground",
        },
      }}
      {...props}
    />
  );
};

export { Toaster };
