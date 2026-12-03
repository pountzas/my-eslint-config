type Other = {
  FunctionComponent: (props: { label: string }) => string;
};

export const Label: Other.FunctionComponent = (props) => props.label;
